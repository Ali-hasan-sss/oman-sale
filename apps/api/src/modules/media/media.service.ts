import fs from 'node:fs/promises';

import { env } from '../../config/env';
import { ApiError } from '../../shared/utils/api-error';
import { getMediaKey, isMediaReference } from '../../shared/utils/media-reference';
import { getPublicMediaAccess, getPublicMediaBaseUrl } from '../../shared/utils/media-reference';
import { mediaStorage } from '../../shared/utils/media-storage';
import { enqueueMediaUploadJob, getMediaUploadJobStatus } from './media-upload.jobs';
import type { UploadMediaQuery } from './media.validation';

const allowedImageMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const allowedVideoMimeTypes = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const allowedDocumentMimeTypes = new Set(['application/pdf']);
const maxMediaSizeBytes = 25 * 1024 * 1024;
const maxDocumentSizeBytes = 8 * 1024 * 1024;
const objectKeyPattern = /^[a-z0-9][a-z0-9/_-]*\.[a-z0-9]+$/i;

export class MediaService {
  getPublicConfig() {
    return {
      publicBaseUrl: getPublicMediaBaseUrl(),
      access: getPublicMediaAccess()
    };
  }

  private normalizeObjectKey(input: string) {
    const trimmed = input.trim().replace(/^\/+/, '');
    const key = isMediaReference(trimmed) ? getMediaKey(trimmed) : trimmed;

    if (!key || key.includes('..') || !objectKeyPattern.test(key)) {
      throw new ApiError(400, 'Invalid media path');
    }

    const prefix = env.AWS_S3_PREFIX;
    if (!key.startsWith(`${prefix}/`)) {
      throw new ApiError(403, 'Forbidden media path');
    }

    return key;
  }

  private mapStorageError(objectKey: string, error: unknown): never {
    const metadata =
      typeof error === 'object' && error && '$metadata' in error
        ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        : undefined;
    const status = Number(metadata?.httpStatusCode);
    const name = typeof error === 'object' && error && 'name' in error ? String((error as { name?: string }).name) : '';
    const missing = status === 404 || name === 'NoSuchKey' || name === 'NotFound';
    const invalidRange = status === 416 || name === 'InvalidRange' || name === 'RequestedRangeNotSatisfiable';
    const busy = name === 'MediaReadBusy' || name === 'TimeoutError';

    if (invalidRange) {
      throw new ApiError(416, 'Requested range not satisfiable');
    }

    if (name === 'AbortError') {
      throw Object.assign(new Error('Media request cancelled'), { name: 'AbortError' });
    }

    if (busy) {
      console.warn('[media] stream busy/timeout', objectKey, name);
      throw new ApiError(503, 'Media temporarily unavailable');
    }

    if (!missing) {
      console.error('[media] failed to stream object', objectKey, name || error);
      throw new ApiError(503, 'Media temporarily unavailable');
    }

    throw new ApiError(404, 'Media not found');
  }

  async headObject(rawKey: string) {
    const objectKey = this.normalizeObjectKey(rawKey);

    try {
      return await mediaStorage.head(objectKey);
    } catch (error) {
      this.mapStorageError(objectKey, error);
    }
  }

  async streamObject(rawKey: string, range?: { start: number; end?: number }, signal?: AbortSignal) {
    const objectKey = this.normalizeObjectKey(rawKey);

    try {
      return await mediaStorage.read(objectKey, { range, signal });
    } catch (error) {
      this.mapStorageError(objectKey, error);
    }
  }

  async getDownloadUrl(rawKey: string) {
    const objectKey = this.normalizeObjectKey(rawKey);

    try {
      // Skip HeadObject here so listing-page bursts only mint redirects (cheap),
      // instead of doubling S3 API traffic under load.
      const url = await mediaStorage.getDownloadUrl(objectKey);
      if (!url) {
        throw new ApiError(503, 'Media download URL unavailable');
      }
      return { objectKey, url };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      this.mapStorageError(objectKey, error);
    }
  }

  private assertUploadAllowed(file: Express.Multer.File, query: UploadMediaQuery) {
    const isVideo = allowedVideoMimeTypes.has(file.mimetype);
    const isImage = allowedImageMimeTypes.has(file.mimetype);
    const isDocument = allowedDocumentMimeTypes.has(file.mimetype);
    const isVerificationUpload = query.folder === 'verification';

    if (!isVideo && !isImage && !(isVerificationUpload && isDocument)) {
      throw new ApiError(400, 'Unsupported file type');
    }

    const maxSize = isDocument ? maxDocumentSizeBytes : maxMediaSizeBytes;
    if (file.size > maxSize) {
      throw new ApiError(400, isVideo ? 'Video is too large' : isDocument ? 'Document is too large' : 'File is too large');
    }
  }

  private async removeTempFile(filePath: string | undefined) {
    if (!filePath) return;
    await fs.rm(filePath, { force: true }).catch(() => undefined);
  }

  /**
   * Accept the file onto disk and enqueue background S3 upload.
   * Returns a jobId immediately so the HTTP request does not wait on PutObject.
   */
  async enqueueUpload(file: Express.Multer.File | undefined, query: UploadMediaQuery, userId: string) {
    if (!file) {
      throw new ApiError(400, 'File is required');
    }

    if (!file.path) {
      throw new ApiError(500, 'Upload temp file missing');
    }

    try {
      this.assertUploadAllowed(file, query);

      return await enqueueMediaUploadJob({
        tempPath: file.path,
        folder: query.folder,
        contentType: file.mimetype,
        fileName: file.originalname,
        userId,
        size: file.size
      });
    } catch (error) {
      await this.removeTempFile(file.path);
      throw error;
    }
  }

  getUploadJobStatus(jobId: string, userId: string) {
    return getMediaUploadJobStatus(jobId, userId);
  }
}

export const mediaService = new MediaService();
