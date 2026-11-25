import type { AxiosInstance } from 'axios';
import axios from 'axios';

import { api } from '@/lib/api';
import {
  MediaCompressionError,
  MediaUploadCancelledError,
  abortActiveMediaCompression,
  mediaNeedsCompression,
  prepareMediaForUpload
} from '@/lib/media-compress';

export type MediaFolder = 'ads' | 'stores' | 'profiles' | 'chat' | 'banners' | 'hero' | 'tourism' | 'articles' | 'categories' | 'verification' | 'general';

export type MediaUploadResult = {
  key: string;
  url: string;
  provider: 'local' | 's3';
};

export type MediaUploadStage = 'compressing' | 'uploading' | 'processing';

export type MediaUploadOptions = {
  onStageChange?: (stage: MediaUploadStage) => void;
  /** Continuous 0–1 progress across compress → upload → process (never resets). */
  onProgress?: (ratio: number) => void;
  /** @deprecated Prefer onProgress — kept for compatibility. */
  onCompressProgress?: (ratio: number) => void;
  /** @deprecated Prefer onProgress — kept for compatibility. */
  onUploadProgress?: (ratio: number) => void;
  client?: AxiosInstance;
  signal?: AbortSignal;
};

type UploadJobAccepted = { jobId: string };

type UploadJobStatus = {
  jobId: string;
  status: 'queued' | 'active' | 'completed' | 'failed' | 'unknown';
  progress: number;
  result?: MediaUploadResult;
  error?: string;
};

const POLL_INTERVAL_MS = 1000;
const POLL_TIMEOUT_MS = 5 * 60 * 1000;

type ProgressWindow = { start: number; end: number };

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

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function mapIntoWindow(window: ProgressWindow, localRatio: number) {
  return window.start + (window.end - window.start) * clamp01(localRatio);
}

function createProgressReporter(options?: MediaUploadOptions) {
  let highest = 0;

  return (ratio: number) => {
    const next = Math.max(highest, clamp01(ratio));
    highest = next;
    options?.onProgress?.(next);
    options?.onCompressProgress?.(next);
    options?.onUploadProgress?.(next);
  };
}

async function waitForUploadJob(
  client: AxiosInstance,
  jobId: string,
  window: ProgressWindow,
  report: (ratio: number) => void,
  signal?: AbortSignal
): Promise<MediaUploadResult> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < POLL_TIMEOUT_MS) {
    throwIfAborted(signal);

    const response = await client.get<{ data: UploadJobStatus }>(`/media/upload/jobs/${encodeURIComponent(jobId)}`, {
      signal,
      timeout: 30_000
    });
    const job = response.data.data;

    if (job.status === 'completed' && job.result) {
      report(window.end);
      return job.result;
    }

    if (job.status === 'failed') {
      throw new Error(job.error || 'Upload failed');
    }

    // Keep processing visually moving even when the worker reports coarse steps.
    const local = Math.max(0.15, Math.min(0.95, job.progress || 0.15));
    report(mapIntoWindow(window, local));
    await sleep(POLL_INTERVAL_MS, signal);
  }

  throw new Error('Upload processing timed out');
}

export async function uploadMediaFile(
  file: File,
  folder: MediaFolder,
  options?: MediaUploadOptions
): Promise<MediaUploadResult> {
  const signal = options?.signal;
  throwIfAborted(signal);

  const report = createProgressReporter(options);
  const needsCompression = await mediaNeedsCompression(file);
  throwIfAborted(signal);

  const compressWindow: ProgressWindow = needsCompression ? { start: 0, end: 0.55 } : { start: 0, end: 0 };
  const uploadWindow: ProgressWindow = needsCompression ? { start: 0.55, end: 0.85 } : { start: 0, end: 0.75 };
  const processWindow: ProgressWindow = needsCompression ? { start: 0.85, end: 1 } : { start: 0.75, end: 1 };

  let preparedFile = file;
  if (needsCompression) {
    options?.onStageChange?.('compressing');
    report(compressWindow.start);
    preparedFile = await prepareMediaForUpload(file, {
      onCompressProgress: (ratio) => report(mapIntoWindow(compressWindow, ratio)),
      signal
    });
    report(compressWindow.end);
  }

  throwIfAborted(signal);
  options?.onStageChange?.('uploading');
  report(uploadWindow.start);

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
  throwIfAborted(signal);

  const formData = new FormData();
  formData.append('file', preparedFile);

  const client = options?.client ?? api;

  try {
    const response = await client.post<{ data: UploadJobAccepted | MediaUploadResult }>(
      `/media/upload?folder=${encodeURIComponent(folder)}`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120_000,
        signal,
        onUploadProgress: (event) => {
          if (!event.total || event.total <= 0) return;
          report(mapIntoWindow(uploadWindow, event.loaded / event.total));
        }
      }
    );

    throwIfAborted(signal);
    report(uploadWindow.end);

    const payload = response.data.data;
    if (payload && 'jobId' in payload && typeof payload.jobId === 'string') {
      options?.onStageChange?.('processing');
      report(processWindow.start);
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
      return waitForUploadJob(client, payload.jobId, processWindow, report, signal);
    }

    report(1);
    return payload as MediaUploadResult;
  } catch (error) {
    if (isCancelError(error) || signal?.aborted) {
      abortActiveMediaCompression();
      throw new MediaUploadCancelledError();
    }
    throw error;
  }
}

export { MediaCompressionError, MediaUploadCancelledError, abortActiveMediaCompression };
