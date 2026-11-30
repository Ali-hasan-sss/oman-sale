import axios from 'axios';

import { getApiBaseUrl, http, type ApiEnvelope } from '../lib/api';
import { setMobileMediaBaseUrl } from '../lib/media-url';
import { useAuthStore } from '../stores/auth-store';

const allowedVerificationMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf'
]);
const maxVerificationFileSizeBytes = 8 * 1024 * 1024;

export type MediaUploadResult = {
  key: string;
  url?: string;
  provider?: 'local' | 's3';
};

export async function bootstrapMobileMediaConfig() {
  try {
    const response = await http.get<
      ApiEnvelope<{ publicBaseUrl: string | null; access?: 'private' | 'public' | 'local' }>
    >('/media/config');
    const { publicBaseUrl, access } = response.data.data;
    if (access === 'public' && publicBaseUrl) {
      setMobileMediaBaseUrl(publicBaseUrl);
      return;
    }
    setMobileMediaBaseUrl(`${getApiBaseUrl().replace(/\/$/, '')}/media/files`);
  } catch {
    setMobileMediaBaseUrl(`${getApiBaseUrl().replace(/\/$/, '')}/media/files`);
  }
}

export type MediaUploadFolder = 'ads' | 'banners' | 'stores' | 'profiles' | 'verification';

export type MediaUploadStage = 'uploading' | 'processing';

export class MediaUploadCancelledError extends Error {
  constructor(message = 'Upload cancelled') {
    super(message);
    this.name = 'MediaUploadCancelledError';
  }
}

type UploadJobAccepted = { jobId: string };

type UploadJobStatus = {
  jobId: string;
  status: 'queued' | 'active' | 'completed' | 'failed' | 'unknown';
  progress: number;
  result?: MediaUploadResult;
  error?: string;
};

type ProgressWindow = { start: number; end: number };

const POLL_INTERVAL_MS = 1000;
const POLL_TIMEOUT_MS = 5 * 60 * 1000;

const UPLOAD_WINDOW: ProgressWindow = { start: 0, end: 0.75 };
const PROCESS_WINDOW: ProgressWindow = { start: 0.75, end: 1 };

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function mapIntoWindow(window: ProgressWindow, localRatio: number) {
  return window.start + (window.end - window.start) * clamp01(localRatio);
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new MediaUploadCancelledError();
  }
}

function isCancelError(error: unknown) {
  if (error instanceof MediaUploadCancelledError) return true;
  if (axios.isCancel(error)) return true;
  if (typeof error === 'object' && error && 'code' in error && (error as { code?: string }).code === 'ERR_CANCELED') {
    return true;
  }
  if (typeof error === 'object' && error && 'name' in error && (error as { name?: string }).name === 'CanceledError') {
    return true;
  }
  return false;
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new MediaUploadCancelledError());
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(new MediaUploadCancelledError());
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function createProgressReporter(onProgress?: (ratio: number) => void) {
  let highest = 0;
  return (ratio: number) => {
    const next = Math.max(highest, clamp01(ratio));
    highest = next;
    onProgress?.(next);
  };
}

async function waitForUploadJob(
  jobId: string,
  window: ProgressWindow,
  report: (ratio: number) => void,
  signal?: AbortSignal
): Promise<MediaUploadResult> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < POLL_TIMEOUT_MS) {
    throwIfAborted(signal);

    const response = await http.get<ApiEnvelope<UploadJobStatus>>(
      `/media/upload/jobs/${encodeURIComponent(jobId)}`,
      { timeout: 30_000, signal }
    );
    const job = response.data.data;

    if (job.status === 'completed' && job.result) {
      report(window.end);
      return job.result;
    }

    if (job.status === 'failed') {
      throw new Error(job.error || 'Upload failed');
    }

    const local = Math.max(0.15, Math.min(0.95, job.progress || 0.15));
    report(mapIntoWindow(window, local));
    await sleep(POLL_INTERVAL_MS, signal);
  }

  throw new Error('Upload processing timed out');
}

function postMultipartWithXhr<T>(input: {
  url: string;
  formData: FormData;
  token?: string;
  timeoutMs: number;
  signal?: AbortSignal;
  onUploadProgress?: (loaded: number, total: number) => void;
}): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', input.url);
    xhr.timeout = input.timeoutMs;
    xhr.responseType = 'json';
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-Client-Source', 'mobile');
    if (input.token) {
      xhr.setRequestHeader('Authorization', `Bearer ${input.token}`);
    }
    // Do NOT set Content-Type — RN must inject multipart boundary.

    const onAbort = () => {
      xhr.abort();
      reject(new MediaUploadCancelledError());
    };
    input.signal?.addEventListener('abort', onAbort, { once: true });

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return;
      input.onUploadProgress?.(event.loaded, event.total);
    };

    xhr.onload = () => {
      input.signal?.removeEventListener('abort', onAbort);
      const body = (xhr.response ?? (() => {
        try {
          return JSON.parse(xhr.responseText);
        } catch {
          return null;
        }
      })()) as T | { message?: string } | null;

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body as T);
        return;
      }

      const message =
        body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
          ? body.message
          : `Upload failed (${xhr.status})`;
      const error = new Error(message) as Error & { response?: { status: number; data: unknown } };
      error.response = { status: xhr.status, data: body };
      reject(error);
    };

    xhr.onerror = () => {
      input.signal?.removeEventListener('abort', onAbort);
      reject(new Error('Network Error'));
    };
    xhr.ontimeout = () => {
      input.signal?.removeEventListener('abort', onAbort);
      reject(new Error('Upload timed out'));
    };
    xhr.onabort = () => {
      input.signal?.removeEventListener('abort', onAbort);
      reject(new MediaUploadCancelledError());
    };

    xhr.send(input.formData);
  });
}

async function postUploadAndAwaitResult(input: {
  formData: FormData;
  folder: string;
  transferTimeoutMs: number;
  onProgress?: (ratio: number) => void;
  onStageChange?: (stage: MediaUploadStage) => void;
  signal?: AbortSignal;
}): Promise<MediaUploadResult> {
  const report = createProgressReporter(input.onProgress);
  throwIfAborted(input.signal);

  input.onStageChange?.('uploading');
  report(UPLOAD_WINDOW.start);

  try {
    // Prefer XHR over Axios for RN FormData — Axios often yields opaque "Network Error"
    // when Content-Type/boundary handling goes wrong on Android.
    const envelope = await postMultipartWithXhr<ApiEnvelope<UploadJobAccepted | MediaUploadResult>>({
      url: `${getApiBaseUrl()}/media/upload?folder=${encodeURIComponent(input.folder)}`,
      formData: input.formData,
      token: useAuthStore.getState().accessToken,
      timeoutMs: input.transferTimeoutMs,
      signal: input.signal,
      onUploadProgress: (loaded, total) => {
        report(mapIntoWindow(UPLOAD_WINDOW, loaded / total));
      }
    });

    throwIfAborted(input.signal);
    report(UPLOAD_WINDOW.end);

    // Some RN/XHR paths return `{ data: T }` while others already return `T`.
    const payload =
      envelope && typeof envelope === 'object' && 'data' in envelope
        ? (envelope as ApiEnvelope<UploadJobAccepted | MediaUploadResult>).data
        : (envelope as UploadJobAccepted | MediaUploadResult);

    if (payload && typeof payload === 'object' && 'jobId' in payload && typeof payload.jobId === 'string') {
      input.onStageChange?.('processing');
      report(PROCESS_WINDOW.start);
      return waitForUploadJob(payload.jobId, PROCESS_WINDOW, report, input.signal);
    }

    const result = payload as MediaUploadResult;
    if (!result?.key && !(result as { url?: string } | null)?.url) {
      throw new Error('Upload completed without a media key');
    }

    report(1);
    return result;
  } catch (error) {
    if (isCancelError(error) || input.signal?.aborted) {
      throw new MediaUploadCancelledError();
    }
    throw error;
  }
}

export async function uploadVerificationDocument(input: {
  uri: string;
  name: string;
  mimeType: string;
  size?: number | null;
  onProgress?: (ratio: number) => void;
  onUploadProgress?: (ratio: number) => void;
  onStageChange?: (stage: MediaUploadStage) => void;
  signal?: AbortSignal;
}) {
  if (!allowedVerificationMimeTypes.has(input.mimeType)) {
    throw new Error('UNSUPPORTED_VERIFICATION_FILE');
  }

  if (input.size && input.size > maxVerificationFileSizeBytes) {
    throw new Error('VERIFICATION_FILE_TOO_LARGE');
  }

  const formData = new FormData();
  formData.append('file', {
    uri: input.uri,
    name: input.name,
    type: input.mimeType
  } as unknown as Blob);

  return postUploadAndAwaitResult({
    formData,
    folder: 'verification',
    transferTimeoutMs: 180_000,
    onProgress: input.onProgress ?? input.onUploadProgress,
    onStageChange: input.onStageChange,
    signal: input.signal
  });
}

const allowedAdImageMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const allowedAdVideoMimeTypes = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const maxAdFileSizeBytes = 25 * 1024 * 1024;
export const maxAdVideoBytes = 25 * 1024 * 1024;

export function isAdVideoTooLarge(size?: number | null) {
  return typeof size === 'number' && size > maxAdVideoBytes;
}

async function resolveLocalFileSize(uri: string, size?: number | null) {
  if (typeof size === 'number' && size > 0) return size;
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    return blob.size > 0 ? blob.size : null;
  } catch {
    return null;
  }
}

export async function uploadAdMedia(input: {
  uri: string;
  name: string;
  mimeType: string;
  size?: number | null;
  kind: 'image' | 'video';
  folder?: Exclude<MediaUploadFolder, 'verification'>;
  onProgress?: (ratio: number) => void;
  /** @deprecated Prefer onProgress */
  onUploadProgress?: (ratio: number) => void;
  onStageChange?: (stage: MediaUploadStage) => void;
  signal?: AbortSignal;
}) {
  const allowed = input.kind === 'video' ? allowedAdVideoMimeTypes : allowedAdImageMimeTypes;
  if (!allowed.has(input.mimeType)) {
    throw new Error('UNSUPPORTED_AD_FILE');
  }

  if (input.kind === 'video') {
    const videoSize = await resolveLocalFileSize(input.uri, input.size);
    if (isAdVideoTooLarge(videoSize)) {
      throw new Error('AD_FILE_TOO_LARGE');
    }
  } else if (input.size && input.size > maxAdFileSizeBytes) {
    throw new Error('AD_FILE_TOO_LARGE');
  }

  const formData = new FormData();
  formData.append('file', {
    uri: input.uri,
    name: input.name,
    type: input.mimeType
  } as unknown as Blob);

  try {
    return await postUploadAndAwaitResult({
      formData,
      folder: input.folder ?? 'ads',
      transferTimeoutMs: 300_000,
      onProgress: input.onProgress ?? input.onUploadProgress,
      onStageChange: input.onStageChange,
      signal: input.signal
    });
  } catch (error) {
    if (error instanceof MediaUploadCancelledError) throw error;
    if (input.kind === 'video' && isVideoTooLargeResponse(error)) {
      throw new Error('AD_FILE_TOO_LARGE');
    }
    throw error;
  }
}

function isVideoTooLargeResponse(error: unknown) {
  if (typeof error !== 'object' || !error || !('response' in error)) return false;
  const response = (error as { response?: { status?: number; data?: { message?: string } } }).response;
  if (!response) return false;
  if (response.status === 413) return true;
  return /too large/i.test(response.data?.message ?? '');
}
