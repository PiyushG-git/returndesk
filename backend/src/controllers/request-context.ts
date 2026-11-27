import type { Request } from 'express';
import { type Actor, FIELD_LIMITS } from '../domain/return-request.js';
import { AppError } from '../errors/app-error.js';
import { REFERENCE_PATTERN } from '../validators/return-request.schemas.js';

/** A reference that cannot exist is a 404, never a database error. */
export function referenceFrom(req: Request): string {
  const raw = String(req.params.reference ?? '');
  const reference = raw.trim().toUpperCase();
  if (!REFERENCE_PATTERN.test(reference)) {
    throw new AppError('REQUEST_NOT_FOUND', `Return request ${raw} was not found.`, { reference: raw });
  }
  return reference;
}

/**
 * There is no login, so the agent's display name arrives in an optional
 * X-Actor-Name header and is recorded on notes and history. HTTP callers are
 * always HUMAN; only the server-side assistant acts as AI.
 */
export function contextFrom(req: Request): { actor: Actor } {
  const name = req.get('X-Actor-Name')?.trim().slice(0, FIELD_LIMITS.actorName) || null;
  return { actor: { kind: 'HUMAN', name } };
}
