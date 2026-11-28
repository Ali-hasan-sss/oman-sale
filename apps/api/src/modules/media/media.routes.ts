import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import { Router } from 'express';
import multer from 'multer';

import { requireAuth } from '../../shared/middleware/auth';
import { asyncHandler } from '../../shared/utils/async-handler';
import { validateRequest } from '../../shared/validators/validate-request';
import { getMediaUploadTempRoot } from './media-upload.jobs';
import { mediaController } from './media.controller';
import { uploadMediaQuerySchema } from './media.validation';

const tmpRoot = getMediaUploadTempRoot();

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(tmpRoot, { recursive: true });
      cb(null, tmpRoot);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').slice(0, 16);
      cb(null, `${randomUUID()}${ext}`);
    }
  }),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 }
});

export const mediaRoutes = Router();

mediaRoutes.get('/config', asyncHandler(mediaController.getConfig));

mediaRoutes.get(/^\/files\/(.+)$/, asyncHandler(mediaController.streamFile));
mediaRoutes.head(/^\/files\/(.+)$/, asyncHandler(mediaController.streamFile));

mediaRoutes.get('/upload/jobs/:jobId', requireAuth, asyncHandler(mediaController.getUploadJobStatus));

mediaRoutes.post(
  '/upload',
  requireAuth,
  upload.single('file'),
  validateRequest({ query: uploadMediaQuerySchema }),
  asyncHandler(mediaController.upload)
);
