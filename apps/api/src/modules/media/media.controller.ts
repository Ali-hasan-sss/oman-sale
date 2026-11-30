import type { Request, Response } from 'express';

import { mediaService } from './media.service';
import type { UploadMediaQuery } from './media.validation';

function parseByteRange(header: string | undefined) {
  if (!header || !header.startsWith('bytes=')) return undefined;

  const spec = header.slice('bytes='.length).split(',')[0]?.trim();
  if (!spec) return undefined;

  const [rawStart, rawEnd] = spec.split('-', 2);
  if (rawStart === '' && rawEnd) {
    // suffix form bytes=-500 requires knowing the total size first; skip for now.
    return undefined;
  }

  const start = Number(rawStart);
  if (!Number.isFinite(start) || start < 0) return undefined;

  if (rawEnd === '' || rawEnd == null) {
    return { start };
  }

  const end = Number(rawEnd);
  if (!Number.isFinite(end) || end < start) return undefined;
  return { start, end };
}

export class MediaController {
  async getConfig(_req: Request, res: Response) {
    res.json({ data: mediaService.getPublicConfig() });
  }

  async streamFile(req: Request, res: Response) {
    const objectKey = decodeURIComponent(String((req.params as Record<string, string>)[0] ?? ''));

    if (req.method === 'HEAD') {
      const meta = await mediaService.headObject(objectKey);
      res.setHeader('Content-Type', meta.contentType);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', String(meta.contentLength));
      if (meta.cacheControl) {
        res.setHeader('Cache-Control', meta.cacheControl);
      }
      res.status(200).end();
      return;
    }

    const abort = new AbortController();
    const cancel = () => abort.abort();
    req.on('aborted', cancel);
    res.on('close', cancel);

    try {
      const requestedRange = parseByteRange(req.header('range') ?? undefined);
      const file = await mediaService.streamObject(objectKey, requestedRange, abort.signal);

      if (abort.signal.aborted || res.writableEnded) {
        file.stream.destroy();
        return;
      }

      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Accept-Ranges', 'bytes');
      if (file.cacheControl) {
        res.setHeader('Cache-Control', file.cacheControl);
      }
      if (typeof file.contentLength === 'number') {
        res.setHeader('Content-Length', String(file.contentLength));
      }

      const isPartial = Boolean(requestedRange);
      if (isPartial && typeof file.totalSize === 'number' && requestedRange) {
        const start = requestedRange.start;
        const end =
          typeof file.contentLength === 'number'
            ? start + file.contentLength - 1
            : typeof requestedRange.end === 'number'
              ? requestedRange.end
              : file.totalSize - 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${file.totalSize}`);
      } else {
        res.status(200);
      }

      const release = () => {
        file.stream.destroy();
      };
      res.on('close', release);
      file.stream.on('error', () => {
        if (!res.headersSent) {
          res.status(404).end();
        } else {
          res.destroy();
        }
      });

      file.stream.pipe(res);
    } catch (error) {
      const name = typeof error === 'object' && error && 'name' in error ? String((error as { name?: string }).name) : '';
      if (name === 'AbortError' || abort.signal.aborted || res.writableEnded) {
        return;
      }
      throw error;
    } finally {
      req.off('aborted', cancel);
      res.off('close', cancel);
    }
  }

  async upload(req: Request, res: Response) {
    const userId = req.user!.id;
    const job = await mediaService.enqueueUpload(req.file, req.query as unknown as UploadMediaQuery, userId);
    res.status(202).json({ data: job });
  }

  async getUploadJobStatus(req: Request, res: Response) {
    const jobId = String(req.params.jobId ?? '');
    const userId = req.user!.id;
    // Polling endpoint — never return 304/ETag caches of a previous queued status.
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.removeHeader('ETag');
    res.status(200).json({ data: await mediaService.getUploadJobStatus(jobId, userId) });
  }
}

export const mediaController = new MediaController();
