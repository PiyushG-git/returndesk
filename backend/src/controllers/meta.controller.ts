import type { RequestHandler } from 'express';
import { meta } from '../views/meta.view.js';

/** GET /api/meta: statuses (with legal next moves), reasons, resolutions and sort fields. */
export const show: RequestHandler = (_req, res) => {
  res.json({ data: meta() });
};
