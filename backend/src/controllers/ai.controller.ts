import type { Request, Response } from 'express';
import { reviewRequest } from '../services/ai-review.service.js';
import * as view from '../views/return-request.view.js';
import { contextFrom, referenceFrom } from './request-context.js';

/** POST /return-requests/:reference/ai-review: an advisory review, stored for audit. */
export async function review(req: Request, res: Response) {
  const created = await reviewRequest(referenceFrom(req), contextFrom(req));
  res.status(201).json({ data: view.aiReview(created) });
}
