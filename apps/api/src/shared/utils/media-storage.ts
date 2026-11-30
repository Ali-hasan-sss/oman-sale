import { randomUUID } from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs/promises';
import https from 'node:https';
import path from 'node:path';
import { createReadStream } from 'node:fs';
import type { Readable } from 'node:stream';

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Upload } from '@aws-sdk/lib-storage';
import { NodeHttpHandler } from '@smithy/node-http-handler';

import { env } from '../../config/env';
import {
  buildDirectObjectUrl,
  getMediaKey,
  getPublicMediaAccess,
  resolveMediaUrl,
  toMediaReference
} from './media-reference';

/** Long enough for video seeking sessions after the browser follows a redirect. */
const PRESIGNED_URL_EXPIRES_SECONDS = 6 * 60 * 60;

export type MediaFolder = 'ads' | 'stores' | 'profiles' | 'chat' | 'banners' | 'hero' | 'tourism' | 'articles' | 'categories' | 'general' | 'verification';

export type UploadInput = {
  buffer?: Buffer;
  /** Prefer streaming from disk for large media — avoids Buffer PutObject stalls. */
  filePath?: string;
  fileName: string;
  contentType: string;
  folder: MediaFolder;
  size?: number;
  onProgress?: (ratio: number) => void;
};

const MULTIPART_THRESHOLD_BYTES = 1 * 1024 * 1024;
/** Cap stalled S3 transfers so local fallback can take over in development. */
const UPLOAD_REQUEST_TIMEOUT_MS = 90_000;

export type UploadResult = {
  key: string;
  url: string;
  provider: 'local' | 's3';
};

export type MediaByteRange = {
  start: number;
  /** Inclusive end byte. Omit for open-ended ranges (`bytes=1000-`). */
  end?: number;
};

export type MediaObjectStream = {
  stream: Readable;
  contentType: string;
  cacheControl?: string;
  contentLength?: number;
  /** Total object size when known (needed for Accept-Ranges / Content-Range). */
  totalSize?: number;
  /** True when the returned stream is a partial byte range. */
  partial?: boolean;
};

export type MediaObjectMeta = {
  contentType: string;
  cacheControl?: string;
  contentLength: number;
};

export type MediaReadOptions = {
  range?: MediaByteRange;
  signal?: AbortSignal;
};

export interface MediaStorage {
  upload(input: UploadInput): Promise<UploadResult>;
  read(objectKey: string, options?: MediaReadOptions): Promise<MediaObjectStream>;
  head(objectKey: string): Promise<MediaObjectMeta>;
  /** Browser-facing download URL (direct public object URL or short-lived signed URL). */
  getDownloadUrl(objectKey: string): Promise<string | null>;
  delete(reference: string): Promise<void>;
}

const extensionByMime: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'application/pdf': 'pdf'
};

function resolveExtension(fileName: string, contentType: string) {
  const fromMime = extensionByMime[contentType];
  if (fromMime) return fromMime;

  const fromName = path.extname(fileName).replace(/^\./, '').toLowerCase();
  if (fromName) return fromName;

  return 'bin';
}

function buildObjectKey(folder: MediaFolder, fileName: string, contentType: string) {
  const year = new Date().getFullYear().toString();
  const extension = resolveExtension(fileName, contentType);
  const segments = [env.AWS_S3_PREFIX, folder, year, `${randomUUID()}.${extension}`].filter(Boolean);
  return segments.join('/');
}

const localUploadsRoot = path.resolve(process.cwd(), 'uploads');

export class LocalMediaStorage implements MediaStorage {
  async upload(input: UploadInput): Promise<UploadResult> {
    const objectKey = buildObjectKey(input.folder, input.fileName, input.contentType);
    const diskPath = path.join(localUploadsRoot, objectKey);
    await fs.mkdir(path.dirname(diskPath), { recursive: true });

    if (input.filePath) {
      await fs.copyFile(input.filePath, diskPath);
    } else if (input.buffer) {
      await fs.writeFile(diskPath, input.buffer);
    } else {
      throw new Error('Upload requires buffer or filePath');
    }

    input.onProgress?.(1);
    const reference = toMediaReference(objectKey);

    return {
      key: reference,
      url: resolveMediaUrl(reference),
      provider: 'local'
    };
  }

  async read(objectKey: string, options?: MediaReadOptions): Promise<MediaObjectStream> {
    const range = options?.range;
    const diskPath = path.join(localUploadsRoot, objectKey);
    const stats = await fs.stat(diskPath);
    const totalSize = stats.size;
    const start = range ? Math.max(0, range.start) : 0;
    const end = range
      ? Math.min(range.end ?? totalSize - 1, totalSize - 1)
      : totalSize - 1;
    const stream = createReadStream(diskPath, totalSize > 0 ? { start, end } : undefined);
    const extension = path.extname(objectKey).replace(/^\./, '').toLowerCase();
    const contentType =
      extension === 'png'
        ? 'image/png'
        : extension === 'webp'
          ? 'image/webp'
          : extension === 'gif'
            ? 'image/gif'
            : extension === 'mp4'
              ? 'video/mp4'
              : extension === 'webm'
                ? 'video/webm'
                : extension === 'mov'
                  ? 'video/quicktime'
                  : 'image/jpeg';

    return {
      stream,
      contentType,
      cacheControl: 'public, max-age=31536000, immutable',
      contentLength: totalSize > 0 ? end - start + 1 : 0,
      totalSize,
      partial: Boolean(range) && totalSize > 0
    };
  }

  async head(objectKey: string): Promise<MediaObjectMeta> {
    const diskPath = path.join(localUploadsRoot, objectKey);
    const stats = await fs.stat(diskPath);
    const extension = path.extname(objectKey).replace(/^\./, '').toLowerCase();
    const contentType =
      extension === 'png'
        ? 'image/png'
        : extension === 'webp'
          ? 'image/webp'
          : extension === 'gif'
            ? 'image/gif'
            : extension === 'mp4'
              ? 'video/mp4'
              : extension === 'webm'
                ? 'video/webm'
                : extension === 'mov'
                  ? 'video/quicktime'
                  : 'image/jpeg';

    return {
      contentType,
      cacheControl: 'public, max-age=31536000, immutable',
      contentLength: stats.size
    };
  }

  async getDownloadUrl(_objectKey: string): Promise<string | null> {
    // Local files stay streamed by the API.
    return null;
  }

  async delete(reference: string): Promise<void> {
    const objectKey = getMediaKey(reference);
    const diskPath = path.join(localUploadsRoot, objectKey);
    await fs.rm(diskPath, { force: true });
  }
}

class AsyncSemaphore {
  private active = 0;
  private readonly waiters: Array<{
    wake: () => void;
    cancel: (error: Error) => void;
  }> = [];

  constructor(private readonly limit: number) {}

  getStats() {
    return { active: this.active, waiting: this.waiters.length, limit: this.limit };
  }

  async acquire(options?: { timeoutMs?: number; signal?: AbortSignal }) {
    const timeoutMs = options?.timeoutMs ?? 8_000;
    const signal = options?.signal;

    if (signal?.aborted) {
      throw Object.assign(new Error('Media read aborted'), { name: 'AbortError' });
    }

    if (this.active < this.limit) {
      this.active += 1;
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const entry = {
        wake: () => {
          cleanup();
          this.active += 1;
          resolve();
        },
        cancel: (error: Error) => {
          cleanup();
          reject(error);
        }
      };

      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        const index = this.waiters.indexOf(entry);
        if (index >= 0) this.waiters.splice(index, 1);
      };

      const onAbort = () => {
        entry.cancel(Object.assign(new Error('Media read aborted'), { name: 'AbortError' }));
      };

      const timer = setTimeout(() => {
        entry.cancel(Object.assign(new Error('Media read queue busy'), { name: 'MediaReadBusy' }));
      }, timeoutMs);

      signal?.addEventListener('abort', onAbort, { once: true });
      this.waiters.push(entry);
    });
  }

  release() {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiters.shift();
    if (next) next.wake();
  }
}

function isRetryableS3Error(error: unknown) {
  const name = typeof error === 'object' && error && 'name' in error ? String((error as { name?: string }).name) : '';
  return name === 'TimeoutError' || name === 'AbortError' || name === 'NetworkingError' || name === 'ECONNRESET';
}

const MEDIA_READ_ACQUIRE_TIMEOUT_MS = 8_000;
const MEDIA_GET_OBJECT_TIMEOUT_MS = 25_000;

export class S3MediaStorage implements MediaStorage {
  private client: S3Client;
  private readonly readLimiter = new AsyncSemaphore(96);

  constructor() {
    if (!env.AWS_REGION || !env.AWS_S3_BUCKET || !env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) {
      throw new Error('S3 media provider requires AWS_REGION, AWS_S3_BUCKET, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY');
    }

    dns.setDefaultResultOrder('ipv4first');
    this.client = new S3Client({
      region: env.AWS_REGION,
      // Avoid stacking multi-minute retries on already-hung large uploads.
      maxAttempts: env.NODE_ENV === 'production' ? 3 : 1,
      // Default flexible checksums break browser GETs on presigned URLs (S3 403).
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY
      },
      requestHandler: new NodeHttpHandler({
        // Wait longer under bursty homepage image loads instead of failing fast.
        connectionTimeout: 30_000,
        // Cap hung PutObject/multipart parts (local→us-east-1 was stalling forever).
        requestTimeout: UPLOAD_REQUEST_TIMEOUT_MS,
        throwOnRequestTimeout: true,
        httpsAgent: new https.Agent({
          keepAlive: true,
          keepAliveMsecs: 30_000,
          maxSockets: 250,
          maxFreeSockets: 64,
          scheduling: 'lifo',
          timeout: 120_000,
          lookup: (hostname, options, callback) => {
            dns.lookup(hostname, { ...options, family: 4 }, callback);
          }
        })
      })
    });
  }

  async upload(input: UploadInput): Promise<UploadResult> {
    const objectKey = buildObjectKey(input.folder, input.fileName, input.contentType);
    const reference = toMediaReference(objectKey);
    const bodySize = input.size ?? input.buffer?.byteLength ?? 0;
    const useMultipart = Boolean(input.filePath) || bodySize >= MULTIPART_THRESHOLD_BYTES;

    const body = input.filePath
      ? createReadStream(input.filePath)
      : input.buffer;
    if (!body) {
      throw new Error('Upload requires buffer or filePath');
    }

    if (!useMultipart && input.buffer) {
      await this.client.send(
        new PutObjectCommand({
          Bucket: env.AWS_S3_BUCKET!,
          Key: objectKey,
          Body: input.buffer,
          ContentType: input.contentType,
          CacheControl: 'public, max-age=31536000, immutable'
        }),
        { abortSignal: AbortSignal.timeout(UPLOAD_REQUEST_TIMEOUT_MS) }
      );
      input.onProgress?.(1);
    } else {
      const upload = new Upload({
        client: this.client,
        params: {
          Bucket: env.AWS_S3_BUCKET!,
          Key: objectKey,
          Body: body,
          ContentType: input.contentType,
          CacheControl: 'public, max-age=31536000, immutable'
        },
        queueSize: 3,
        partSize: 5 * 1024 * 1024,
        leavePartsOnError: false
      });

      upload.on('httpUploadProgress', (progress) => {
        if (!progress.total || progress.total <= 0) {
          if (bodySize > 0 && typeof progress.loaded === 'number') {
            input.onProgress?.(Math.min(0.99, progress.loaded / bodySize));
          }
          return;
        }
        input.onProgress?.(Math.min(0.99, (progress.loaded ?? 0) / progress.total));
      });

      const abort = AbortSignal.timeout(UPLOAD_REQUEST_TIMEOUT_MS);
      const onAbort = () => {
        void upload.abort();
      };
      abort.addEventListener('abort', onAbort, { once: true });
      try {
        await upload.done();
      } finally {
        abort.removeEventListener('abort', onAbort);
      }
      input.onProgress?.(1);
    }

    return {
      key: reference,
      url: resolveMediaUrl(reference),
      provider: 's3'
    };
  }

  async read(objectKey: string, options?: MediaReadOptions): Promise<MediaObjectStream> {
    const range = options?.range;
    const signal = options?.signal;

    await this.readLimiter.acquire({
      timeoutMs: MEDIA_READ_ACQUIRE_TIMEOUT_MS,
      signal
    });
    let releaseOnFailure = true;

    try {
      const response = await this.sendGetObjectWithRetry(objectKey, range, signal);

      if (!response.Body) {
        throw new Error('Empty S3 object body');
      }

      const stream = response.Body as Readable;
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        this.readLimiter.release();
      };

      stream.once('end', release);
      stream.once('close', release);
      stream.once('error', release);
      signal?.addEventListener(
        'abort',
        () => {
          stream.destroy();
          release();
        },
        { once: true }
      );
      releaseOnFailure = false;

      const extension = objectKey.split('.').pop()?.toLowerCase();
      const fallbackContentType =
        extension === 'mp4'
          ? 'video/mp4'
          : extension === 'webm'
            ? 'video/webm'
            : extension === 'mov'
              ? 'video/quicktime'
              : extension === 'png'
                ? 'image/png'
                : extension === 'webp'
                  ? 'image/webp'
                  : extension === 'gif'
                    ? 'image/gif'
                    : 'image/jpeg';

      const contentRange = response.ContentRange;
      let totalSize = response.ContentLength;
      let contentLength = response.ContentLength;
      let partial = Boolean(range);

      if (contentRange) {
        // Example: bytes 0-1023/123456
        const match = contentRange.match(/bytes\s+(\d+)-(\d+)\/(\d+|\*)/i);
        if (match) {
          const start = Number(match[1]);
          const end = Number(match[2]);
          contentLength = end - start + 1;
          if (match[3] !== '*') totalSize = Number(match[3]);
          partial = true;
        }
      } else if (typeof response.ContentLength === 'number') {
        totalSize = response.ContentLength;
        contentLength = response.ContentLength;
        partial = false;
      }

      return {
        stream,
        contentType:
          response.ContentType && response.ContentType !== 'application/octet-stream'
            ? response.ContentType
            : fallbackContentType,
        cacheControl: response.CacheControl ?? 'public, max-age=31536000, immutable',
        contentLength,
        totalSize,
        partial
      };
    } finally {
      if (releaseOnFailure) {
        this.readLimiter.release();
      }
    }
  }

  private async sendGetObjectWithRetry(objectKey: string, range?: MediaByteRange, signal?: AbortSignal) {
    let lastError: unknown;

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      if (signal?.aborted) {
        throw Object.assign(new Error('Media read aborted'), { name: 'AbortError' });
      }

      const timeout = AbortSignal.timeout(MEDIA_GET_OBJECT_TIMEOUT_MS);
      const abortSignal =
        signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : timeout;

      try {
        return await this.client.send(
          new GetObjectCommand({
            Bucket: env.AWS_S3_BUCKET!,
            Key: objectKey,
            ...(range
              ? {
                  Range:
                    typeof range.end === 'number'
                      ? `bytes=${range.start}-${range.end}`
                      : `bytes=${range.start}-`
                }
              : {})
          }),
          { abortSignal }
        );
      } catch (error) {
        lastError = error;
        if (signal?.aborted) {
          throw Object.assign(new Error('Media read aborted'), { name: 'AbortError' });
        }
        if (!isRetryableS3Error(error) || attempt === 3) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 250));
      }
    }

    throw lastError;
  }

  async head(objectKey: string): Promise<MediaObjectMeta> {
    const response = await this.client.send(
      new HeadObjectCommand({
        Bucket: env.AWS_S3_BUCKET!,
        Key: objectKey
      })
    );

    const extension = objectKey.split('.').pop()?.toLowerCase();
    const fallbackContentType =
      extension === 'mp4'
        ? 'video/mp4'
        : extension === 'webm'
          ? 'video/webm'
          : extension === 'mov'
            ? 'video/quicktime'
            : extension === 'png'
              ? 'image/png'
              : extension === 'webp'
                ? 'image/webp'
                : extension === 'gif'
                  ? 'image/gif'
                  : 'image/jpeg';

    return {
      contentType:
        response.ContentType && response.ContentType !== 'application/octet-stream'
          ? response.ContentType
          : fallbackContentType,
      cacheControl: response.CacheControl ?? 'public, max-age=31536000, immutable',
      contentLength: Number(response.ContentLength ?? 0)
    };
  }

  async getDownloadUrl(objectKey: string): Promise<string | null> {
    if (getPublicMediaAccess() === 'public') {
      return buildDirectObjectUrl(objectKey);
    }

    // Sign only host so browsers can follow the redirect with a plain GET/Range.
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: env.AWS_S3_BUCKET!,
        Key: objectKey
      }),
      {
        expiresIn: PRESIGNED_URL_EXPIRES_SECONDS,
        signableHeaders: new Set(['host'])
      }
    );
  }

  async delete(reference: string): Promise<void> {
    const objectKey = getMediaKey(reference);

    await this.client.send(
      new DeleteObjectCommand({
        Bucket: env.AWS_S3_BUCKET!,
        Key: objectKey
      })
    );
  }
}

/**
 * Prefer S3, but keep local disk as a safety net so slow/stalled PutObject
 * (common on constrained local uplinks to us-east-1) does not leave jobs hung.
 * Production stays S3-only so objects always land in the shared bucket.
 */
class FallbackMediaStorage implements MediaStorage {
  constructor(
    private readonly primary: MediaStorage,
    private readonly fallback: MediaStorage
  ) {}

  async upload(input: UploadInput): Promise<UploadResult> {
    const size = input.size ?? input.buffer?.byteLength ?? 0;
    // Local uplinks to us-east-1 often stall above ~1MB (~20KB/s). Skip the
    // multi-minute wait for large media in development and store on disk.
    if (size >= MULTIPART_THRESHOLD_BYTES) {
      console.warn('[media] large upload in development — storing locally (S3 uplink too slow)');
      return this.fallback.upload(input);
    }

    try {
      return await this.primary.upload(input);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn('[media] primary upload failed, falling back to local', message);
      return this.fallback.upload(input);
    }
  }

  async read(objectKey: string, options?: MediaReadOptions): Promise<MediaObjectStream> {
    try {
      return await this.primary.read(objectKey, options);
    } catch (error) {
      const name = typeof error === 'object' && error && 'name' in error ? String((error as { name?: string }).name) : '';
      if (name === 'MediaReadBusy' || name === 'AbortError') throw error;
      return this.fallback.read(objectKey, options);
    }
  }

  async head(objectKey: string): Promise<MediaObjectMeta> {
    try {
      return await this.primary.head(objectKey);
    } catch {
      return this.fallback.head(objectKey);
    }
  }

  async getDownloadUrl(objectKey: string): Promise<string | null> {
    try {
      return await this.primary.getDownloadUrl(objectKey);
    } catch {
      return this.fallback.getDownloadUrl(objectKey);
    }
  }

  async delete(reference: string): Promise<void> {
    await Promise.allSettled([this.primary.delete(reference), this.fallback.delete(reference)]);
  }
}

function createMediaStorage(): MediaStorage {
  if (env.MEDIA_PROVIDER === 's3') {
    const s3 = new S3MediaStorage();
    if (env.NODE_ENV === 'production') {
      return s3;
    }
    return new FallbackMediaStorage(s3, new LocalMediaStorage());
  }

  return new LocalMediaStorage();
}

export const mediaStorage = createMediaStorage();
