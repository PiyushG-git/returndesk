import type { Request, Response } from 'express';
import * as service from '../services/return-request.service.js';
import { parseOrThrow } from '../validators/parse.js';
import {
  AddNoteSchema,
  CreateRequestSchema,
  ListQuerySchema,
  TransitionSchema,
  UpdateRequestSchema,
} from '../validators/return-request.schemas.js';
import * as view from '../views/return-request.view.js';
import { contextFrom, referenceFrom } from './request-context.js';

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
