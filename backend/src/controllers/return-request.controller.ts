import type { Request, Response } from 'express';
import { type Actor, FIELD_LIMITS } from '../domain/return-request.js';
import { AppError } from '../errors/app-error.js';
import * as service from '../services/return-request.service.js';
import { parseOrThrow } from '../validators/parse.js';
import {
  AddNoteSchema,
  CreateRequestSchema,
  ListQuerySchema,
  REFERENCE_PATTERN,
  TransitionSchema,
  UpdateRequestSchema,
} from '../validators/return-request.schemas.js';
import * as view from '../views/return-request.view.js';

/**
 * HTTP in, HTTP out: parse and validate, call one service function, render a
 * view. Express 5 forwards rejected promises to the error handler, so refusals
 * thrown below become JSON errors there.
 */

export async function list(req: Request, res: Response) {
  const query = parseOrThrow(ListQuerySchema, req.query, 'INVALID_QUERY');
  const { rows, total } = await service.list(query);
  res.json({
    data: rows.map(view.summary),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  });
}

export async function create(req: Request, res: Response) {
  const input = parseOrThrow(CreateRequestSchema, req.body);
  const created = await service.create(input, contextFrom(req));
  res
    .status(201)
    .location(`/api/return-requests/${created.reference}`)
    .json({ data: view.detail(created) });
}

export async function show(req: Request, res: Response) {
  const request = await service.getDetail(referenceFrom(req));
  res.json({ data: view.detail(request) });
}

export async function update(req: Request, res: Response) {
  const reference = referenceFrom(req);
  const patch = parseOrThrow(UpdateRequestSchema, req.body);
  const updated = await service.correctDetails(reference, patch, contextFrom(req));
  res.json({ data: view.detail(updated) });
}

export async function transition(req: Request, res: Response) {
  const reference = referenceFrom(req);
  const command = parseOrThrow(TransitionSchema, req.body);
  const updated = await service.transition(reference, command, contextFrom(req));
  res.json({ data: view.detail(updated) });
}

export async function remove(req: Request, res: Response) {
  await service.remove(referenceFrom(req), contextFrom(req));
  res.status(204).end();
}

export async function listNotes(req: Request, res: Response) {
  const request = await service.getDetail(referenceFrom(req));
  res.json({ data: request.notes.map(view.note) });
}

export async function addNote(req: Request, res: Response) {
  const reference = referenceFrom(req);
  const { body } = parseOrThrow(AddNoteSchema, req.body);
  const created = await service.addNote(reference, body, contextFrom(req));
  res.status(201).json({ data: view.note(created) });
}

// --- helpers ---------------------------------------------------------------

/** A reference that cannot exist is a 404, never a database error. */
function referenceFrom(req: Request): string {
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
 * always HUMAN; only server-side code could act as AI.
 */
function contextFrom(req: Request): { actor: Actor } {
  const name = req.get('X-Actor-Name')?.trim().slice(0, FIELD_LIMITS.actorName) || null;
  return { actor: { kind: 'HUMAN', name } };
}
