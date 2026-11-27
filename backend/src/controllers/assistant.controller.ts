import type { Request, Response } from 'express';
import { z } from 'zod';
import * as assistant from '../services/assistant.service.js';
import { parseOrThrow } from '../validators/parse.js';
import { contextFrom } from './request-context.js';

const PlanRequestSchema = z.strictObject({
  message: z.string().trim().min(1, 'Type a message.').max(1000, 'At most 1000 characters.'),
  currentReference: z.string().trim().toUpperCase().nullable().optional(),
});

/** POST /assistant/plan: understand a message and propose one action (nothing is written). */
export async function plan(req: Request, res: Response) {
  const { message, currentReference } = parseOrThrow(PlanRequestSchema, req.body);
  res.json({ data: await assistant.plan(message, currentReference ?? null) });
}

/** POST /assistant/execute: run a proposal the agent confirmed; every rule is checked again. */
export async function execute(req: Request, res: Response) {
  res.json({ data: await assistant.execute(req.body, contextFrom(req).actor) });
}
