import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

/**
 * Last stop for every error. Whatever went wrong, the client receives
 * `{ "error": { "code", "message", "details"? } }` with an honest status:
 * never an HTML page, never a 200 with an error inside.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const appError = toAppError(err);

  // Bugs get a full stack trace; an anticipated outage (e.g. the AI service is busy) gets one line.
  if (appError.code === 'INTERNAL_ERROR') {
    console.error(err);
  } else if (appError.status >= 500) {
    console.warn(`${appError.code}: ${appError.message}`);
  }

  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details === undefined ? {} : { details: appError.details }),
    },
  });
};

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  // express.json() (body-parser) tags its errors with a `type`.
  switch (bodyParserErrorType(err)) {
    case 'entity.parse.failed':
      return new AppError('MALFORMED_JSON', 'The request body is not valid JSON.');
    case 'entity.too.large':
      return new AppError('PAYLOAD_TOO_LARGE', 'The request body is too large.');
    case 'charset.unsupported':
    case 'encoding.unsupported':
      return new AppError('UNSUPPORTED_MEDIA_TYPE', 'The request body encoding is not supported.');
    default:
      return new AppError('INTERNAL_ERROR', 'Something went wrong on our side. Please try again.');
  }
}

function bodyParserErrorType(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'type' in err && typeof err.type === 'string') {
    return err.type;
  }
  return undefined;
}
