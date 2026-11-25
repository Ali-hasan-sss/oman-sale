import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

import { env } from '../../config/env';
import { ApiError } from '../utils/api-error';

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  // Skip stack dumps for expected 404s (browser/devtools probes like GET /json/version).
  const isExpectedNotFound = error instanceof ApiError && error.statusCode === 404;
  if (env.NODE_ENV === 'development' && !isExpectedNotFound) {
    console.error(error);
  }

  if (error instanceof ApiError) {
    return res.status(error.statusCode).json({
      message: error.message,
      ...(error.code ? { code: error.code } : {}),
      ...(error.details !== undefined ? { details: error.details } : {})
    });
  }

  if (error instanceof ZodError) {
    return res.status(422).json({ message: 'Validation failed' });
  }

  return res.status(500).json({ message: 'Internal server error' });
};
