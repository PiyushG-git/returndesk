import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

/** Unknown URLs get a JSON 404 instead of Express's default HTML page. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError('ROUTE_NOT_FOUND', `There is no route for ${req.method} ${req.path}.`));
};
