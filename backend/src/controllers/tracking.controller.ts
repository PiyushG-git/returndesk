import type { Request, Response } from 'express';
import { AppError } from '../errors/app-error.js';
import * as photos from '../services/photo.service.js';
import * as trackingService from '../services/tracking.service.js';
import { parseOrThrow } from '../validators/parse.js';
import { FeedbackSchema, TRACKING_TOKEN_PATTERN } from '../validators/return-request.schemas.js';
import { tracking } from '../views/tracking.view.js';

/** A token that cannot exist is a 404, never a database error. */
function tokenFrom(req: Request): string {
  const token = String(req.params.token ?? '').toLowerCase();
  if (!TRACKING_TOKEN_PATTERN.test(token)) {
    throw new AppError('TRACKING_NOT_FOUND', 'This tracking link is not valid, or the request was withdrawn.');
  }
  return token;
}

export async function show(req: Request, res: Response) {
  const token = tokenFrom(req);
  res.json({ data: tracking(await trackingService.getTracking(token), token) });
}

export async function uploadPhoto(req: Request, res: Response) {
  const token = tokenFrom(req);
  const photo = await trackingService.addCustomerPhoto(token, {
    buffer: req.file!.buffer,
    originalName: req.file!.originalname || null,
  });
  res.status(201).json({ data: { id: photo.id, url: `/api/track/${token}/photos/${photo.id}/content` } });
}

export async function photoContent(req: Request, res: Response) {
  const token = tokenFrom(req);
  const request = await trackingService.getTracking(token);
  const photo = request.photos.find((entry) => entry.id === Number(req.params.photoId));
  if (!photo) throw new AppError('TRACKING_NOT_FOUND', 'That photo is not part of this request.');
  const result = await photos.photoContent(photo);
  if (result.kind === 'redirect') {
    res.redirect(302, result.url);
    return;
  }
  res.set('Cache-Control', 'private, max-age=300').type(photo.contentType).send(result.data);
}

export async function giveFeedback(req: Request, res: Response) {
  const token = tokenFrom(req);
  const input = parseOrThrow(FeedbackSchema, req.body);
  const feedback = await trackingService.giveFeedback(token, input);
  res.status(201).json({
    data: { rating: feedback.rating, comment: feedback.comment, createdAt: feedback.createdAt.toISOString() },
  });
}
