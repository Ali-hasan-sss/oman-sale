import type { Request, Response } from 'express';

import { mediaService } from './media.service';
import type { UploadMediaQuery } from './media.validation';

export class MediaController {
  async getConfig(_req: Request, res: Response) {
    res.json({ data: mediaService.getPublicConfig() });
  }

  async streamFile(req: Request, res: Response) {
    const objectKey = decodeURIComponent(String((req.params as Record<string, string>)[0] ?? ''));
    const file = await mediaService.streamObject(objectKey);

    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (file.cacheControl) {
      res.setHeader('Cache-Control', file.cacheControl);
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
