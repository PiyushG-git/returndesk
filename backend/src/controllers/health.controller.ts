import type { RequestHandler } from 'express';

/** GET /api/health: liveness probe for the hosting platform and for humans. */
export const show: RequestHandler = (_req, res) => {
  res.json({ data: { status: 'ok' } });
};
