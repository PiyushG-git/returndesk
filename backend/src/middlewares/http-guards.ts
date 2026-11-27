import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

/** A known URL called with an unsupported method: 405 with an Allow header. */
export function methodNotAllowed(allowed: string[]): RequestHandler {
  return (req, res, next) => {
    res.set('Allow', allowed.join(', '));
    next(
      new AppError('METHOD_NOT_ALLOWED', `${req.method} is not supported here. Use ${allowed.join(' or ')}.`, {
        allowed,
      }),
    );
  };
}

/** Bodies must be JSON; anything else is a 415 rather than a confusing validation error. */
export const requireJsonBody: RequestHandler = (req, _res, next) => {
  const sentBody = req.headers['content-type'] !== undefined && req.headers['content-length'] !== '0';
  if (sentBody && !req.is('application/json')) {
    next(new AppError('UNSUPPORTED_MEDIA_TYPE', 'Send the request body as JSON (Content-Type: application/json).'));
    return;
  }
  next();
};
