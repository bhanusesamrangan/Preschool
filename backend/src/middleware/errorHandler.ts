import {NextFunction, Request, Response} from 'express';
import {ZodError} from 'zod';
import {HttpError} from './requireRole.js';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({error: err.message});
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => `${e.path.join('.')}: ${e.message}`),
    });
  }
  console.error('Unhandled API Error:', err);
  return res.status(500).json({
    error: err instanceof Error ? err.message : 'Internal server error',
  });
}
