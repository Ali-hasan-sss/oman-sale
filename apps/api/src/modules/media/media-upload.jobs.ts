import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { redis } from '../../config/redis';
import { ApiError } from '../../shared/utils/api-error';
import { mediaStorage, type MediaFolder, type UploadResult } from '../../shared/utils/media-storage';

export const MEDIA_UPLOAD_JOB_NAME = 'upload-media';

export type MediaUploadJobData = {
  tempPath: string;
  folder: MediaFolder;
  contentType: string;
  fileName: string;
  userId: string;
  size: number;
};

export type MediaUploadJobStatus = {
  jobId: string;
  status: 'queued' | 'active' | 'completed' | 'failed' | 'unknown';
  progress: number;
  result?: UploadResult;
  error?: string;
};

type StoredUploadJob = {
  jobId: string;
  userId: string;
  status: MediaUploadJobStatus['status'];
  progress: number;
  tempPath: string;
  folder: MediaFolder;
  contentType: string;
  fileName: string;
  size: number;
  result?: UploadResult;
  error?: string;
};

const JOB_TTL_SECONDS = 60 * 60;
const tmpRoot = path.resolve(process.cwd(), 'uploads', 'tmp');
/** In-memory mirror so status stays fresh even if Redis is slow. */
const memoryJobs = new Map<string, StoredUploadJob>();

function jobKey(jobId: string) {
  return `media-upload:job:${jobId}`;
}

async function saveJob(job: StoredUploadJob) {
  memoryJobs.set(job.jobId, { ...job });
  await redis.set(jobKey(job.jobId), JSON.stringify(job), 'EX', JOB_TTL_SECONDS);
}

async function loadJob(jobId: string): Promise<StoredUploadJob | null> {
  const fromMemory = memoryJobs.get(jobId);
  if (fromMemory) return { ...fromMemory };

  const raw = await redis.get(jobKey(jobId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredUploadJob;
    memoryJobs.set(jobId, parsed);
    return { ...parsed };
  } catch {
    return null;
  }
}

export function getMediaUploadTempRoot() {
  return tmpRoot;
}

async function runMediaUpload(jobId: string) {
  const job = await loadJob(jobId);
  if (!job || job.status === 'completed' || job.status === 'failed') return;

  job.status = 'active';
  job.progress = 0.05;
  await saveJob(job);
  console.log('[media-upload] start', jobId, job.size, job.contentType);

  try {
    const result = await mediaStorage.upload({
      filePath: job.tempPath,
      fileName: job.fileName,
      contentType: job.contentType,
      folder: job.folder,
      size: job.size,
      onProgress: (ratio) => {
        const next = 0.05 + Math.min(0.9, Math.max(0, ratio) * 0.9);
        if (next - job.progress < 0.02 && next < 0.95) return;
        job.progress = next;
        void saveJob(job).catch(() => undefined);
      }
    });

    job.status = 'completed';
    job.progress = 1;
    job.result = result;
    await saveJob(job);
    console.log('[media-upload] completed', jobId);
  } catch (error) {
    job.status = 'failed';
    job.progress = Math.max(job.progress, 0.05);
    job.error = error instanceof Error ? error.message : 'Upload failed';
    await saveJob(job);
    console.error('[media-upload] failed', jobId, job.error);
  } finally {
    await fs.rm(job.tempPath, { force: true }).catch(() => undefined);
  }
}

/**
 * Persist the upload job and process S3 PutObject in-process (non-blocking).
 * Avoids BullMQ worker stalls that left jobs stuck in "queued".
 */
export async function enqueueMediaUploadJob(data: MediaUploadJobData) {
  const jobId = randomUUID();
  const job: StoredUploadJob = {
    jobId,
    userId: data.userId,
    status: 'queued',
    progress: 0,
    tempPath: data.tempPath,
    folder: data.folder,
    contentType: data.contentType,
    fileName: data.fileName,
    size: data.size
  };

  try {
    await saveJob(job);
  } catch (error) {
    await fs.rm(data.tempPath, { force: true }).catch(() => undefined);
    throw new ApiError(500, 'Could not create upload job');
  }

  setImmediate(() => {
    void runMediaUpload(jobId);
  });

  return { jobId };
}

/** Kept for BullMQ worker compatibility if old jobs exist. */
export async function processMediaUploadJob(job: {
  data: MediaUploadJobData;
  updateProgress: (value: number) => Promise<void>;
}) {
  const { tempPath, folder, contentType, fileName, size } = job.data;

  try {
    await job.updateProgress(10);

    const result = await mediaStorage.upload({
      filePath: tempPath,
      fileName,
      contentType,
      folder,
      size,
      onProgress: (ratio) => {
        void job.updateProgress(Math.round(10 + ratio * 90));
      }
    });

    await job.updateProgress(100);
    return result;
  } finally {
    await fs.rm(tempPath, { force: true }).catch(() => undefined);
  }
}

export async function getMediaUploadJobStatus(jobId: string, userId: string): Promise<MediaUploadJobStatus> {
  const job = await loadJob(jobId);
  if (!job) {
    throw new ApiError(404, 'Upload job not found');
  }

  if (job.userId !== userId) {
    throw new ApiError(403, 'Forbidden');
  }

  return {
    jobId: job.jobId,
    status: job.status,
    progress: job.progress,
    ...(job.result ? { result: job.result } : {}),
    ...(job.error ? { error: job.error } : {})
  };
}
