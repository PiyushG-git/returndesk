import type { Request, Response } from 'express';
import { AppError } from '../errors/app-error.js';
import * as photos from '../services/photo.service.js';
import { referenceFrom } from './request-context.js';

/** Serves the image: a redirect to a short-lived signed URL in production, the bytes locally. */
export async function content(req: Request, res: Response) {
  const reference = referenceFrom(req);
  const photoId = Number(req.params.photoId ?? '');
  if (!Number.isInteger(photoId) || photoId < 1) {
    throw new AppError('REQUEST_NOT_FOUND', `Photo ${String(req.params.photoId)} was not found.`);
  }
  const photo = await photos.findPhoto(reference, photoId);
  const result = await photos.photoContent(photo);
  if (result.kind === 'redirect') {
    res.redirect(302, result.url);
    return;
  }
  res.set('Cache-Control', 'private, max-age=300').type(photo.contentType).send(result.data);
}
