import { type Prisma } from '../generated/prisma/client.js';
import { prisma } from '../config/prisma.js';
import type { Actor, RequestStatus } from '../domain/return-request.js';
import {
  assertEditable,
  assertRemovable,
  decideTransition,
  type TransitionCommand,
} from '../domain/return-request.policy.js';
import { AppError } from '../errors/app-error.js';
import { isUniqueViolation } from '../models/db-errors.js';
import * as events from '../models/request-event.model.js';
import * as notes from '../models/request-note.model.js';
import * as requests from '../models/return-request.model.js';
import type { ReturnRequestDetail } from '../models/return-request.model.js';
import type {
  CreateRequestInput,
  ListQuery,
  UpdateRequestInput,
} from '../validators/return-request.schemas.js';

/**
 * The only way into return-request data. Every write follows the same shape:
 * open a transaction, lock the row, ask the policy, write the change and its
 * history entry, commit. The database constraints are a second line of defence.
 */

export interface ActionContext {
  actor: Actor;
  /** Injectable clock, used by the seed to back-date history. Defaults to now. */
  now?: Date;
}

export function list(query: ListQuery) {
  return requests.list(prisma, query);
}

export async function getDetail(reference: string): Promise<ReturnRequestDetail> {
  const request = await requests.findDetail(prisma, reference);
  if (!request) throw notFound(reference);
  return request;
}

export async function create(input: CreateRequestInput, ctx: ActionContext): Promise<ReturnRequestDetail> {
  const now = ctx.now ?? new Date();
  return withLiveClashAsConflict(input, () =>
    prisma.$transaction(async (tx) => {
      // Friendly path: name the request that blocks this one (rule 3).
      // The partial unique index still settles two creates racing past this check.
      await assertNoLiveClash(tx, input.orderNumber, input.itemSku);
      const created = await requests.create(tx, input, now);
      await events.append(tx, created.id, { type: 'CREATED' }, ctx.actor, now);
      return requests.findDetailById(tx, created.id);
    }),
  );
}

export async function correctDetails(
  reference: string,
  patch: UpdateRequestInput,
  ctx: ActionContext,
): Promise<ReturnRequestDetail> {
  const now = ctx.now ?? new Date();
  let itemKey: ItemKey | undefined;

  return withLiveClashAsConflict(() => itemKey, () =>
    prisma.$transaction(async (tx) => {
      const locked = await lockOrNotFound(tx, reference);
      assertEditable(reference, locked.status); // rule 4

      const current = await requests.findById(tx, locked.id);
      const changes = changedFields(current, patch);
      if (Object.keys(changes).length === 0) return requests.findDetailById(tx, locked.id);

      // Rule 3 also applies to edits: moving onto another live request's item is refused.
      itemKey = {
        orderNumber: patch.orderNumber ?? current.orderNumber,
        itemSku: patch.itemSku ?? current.itemSku,
      };
      if ('orderNumber' in changes || 'itemSku' in changes) {
        await assertNoLiveClash(tx, itemKey.orderNumber, itemKey.itemSku, locked.id);
      }

      const data = Object.fromEntries(
        Object.entries(changes).map(([field, change]) => [field, change.to]),
      ) as Prisma.ReturnRequestUpdateInput;
      await requests.update(tx, locked.id, data, now);
      await events.append(tx, locked.id, { type: 'DETAILS_CORRECTED', changes }, ctx.actor, now);
      return requests.findDetailById(tx, locked.id);
    }),
  );
}

export async function transition(
  reference: string,
  command: TransitionCommand,
  ctx: ActionContext,
): Promise<ReturnRequestDetail> {
  const now = ctx.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    const locked = await lockOrNotFound(tx, reference);
    const outcome = decideTransition(reference, locked.status, command); // rules 1 and 2

    await requests.update(
      tx,
      locked.id,
      {
        status: outcome.status,
        ...(outcome.resolution === undefined
          ? {}
          : { resolution: outcome.resolution, refundAmount: outcome.refundAmount }),
        ...(outcome.decisionReason === undefined ? {} : { decisionReason: outcome.decisionReason }),
      },
      now,
    );
    await events.append(
      tx,
      locked.id,
      { type: 'STATUS_CHANGED', fromStatus: locked.status, toStatus: outcome.status },
      ctx.actor,
      now,
    );
    return requests.findDetailById(tx, locked.id);
  });
}

export async function remove(reference: string, ctx: ActionContext): Promise<void> {
  const now = ctx.now ?? new Date();
  await prisma.$transaction(async (tx) => {
    const locked = await lockOrNotFound(tx, reference);
    assertRemovable(reference, locked.status); // rule 5
    await requests.update(tx, locked.id, { deletedAt: now }, now);
    await events.append(tx, locked.id, { type: 'REMOVED' }, ctx.actor, now);
  });
}

export async function addNote(reference: string, body: string, ctx: ActionContext) {
  const now = ctx.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    // The lock makes a note and a concurrent removal take turns: no notes on removed requests.
    const locked = await lockOrNotFound(tx, reference);
    return notes.create(tx, locked.id, body, ctx.actor.name, now);
  });
}

// --- helpers ---------------------------------------------------------------

interface ItemKey {
  orderNumber: string;
  itemSku: string;
}

export function notFound(reference: string): AppError {
  return new AppError('REQUEST_NOT_FOUND', `Return request ${reference} was not found.`, { reference });
}

export async function lockOrNotFound(
  tx: Prisma.TransactionClient,
  reference: string,
): Promise<{ id: number; status: RequestStatus }> {
  const locked = await requests.lockVisible(tx, reference);
  if (!locked) throw notFound(reference);
  return locked;
}

function duplicateLive(key: ItemKey, existingReference: string | null): AppError {
  const blocker = existingReference ? ` (${existingReference})` : '';
  return new AppError(
    'DUPLICATE_LIVE_REQUEST',
    `Order ${key.orderNumber} already has a live request${blocker} for item ${key.itemSku}. ` +
      'A new one is allowed once that request is Rejected or Completed.',
    { orderNumber: key.orderNumber, itemSku: key.itemSku, existingReference },
  );
}

async function assertNoLiveClash(
  tx: Prisma.TransactionClient,
  orderNumber: string,
  itemSku: string,
  exceptId?: number,
): Promise<void> {
  const existing = await requests.findLiveReference(tx, orderNumber, itemSku, exceptId);
  if (existing) throw duplicateLive({ orderNumber, itemSku }, existing);
}

/**
 * When two writers race past the friendly pre-check, the partial unique index
 * refuses the second one. Translate that refusal into the same 409.
 */
async function withLiveClashAsConflict<T>(
  key: ItemKey | (() => ItemKey | undefined),
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const itemKey = typeof key === 'function' ? key() : key;
    if (!itemKey) throw error;
    const existing = await requests.findLiveReference(prisma, itemKey.orderNumber, itemKey.itemSku);
    throw duplicateLive(itemKey, existing);
  }
}

const EDITABLE_FIELDS = [
  'customerName',
  'customerEmail',
  'customerPhone',
  'orderNumber',
  'itemSku',
  'itemName',
  'quantity',
  'reason',
] as const;

function changedFields(
  current: Record<(typeof EDITABLE_FIELDS)[number], unknown>,
  patch: UpdateRequestInput,
): events.FieldChanges {
  const changes: events.FieldChanges = {};
  for (const field of EDITABLE_FIELDS) {
    const next = patch[field];
    if (next !== undefined && next !== current[field]) {
      changes[field] = { from: current[field], to: next };
    }
  }
  return changes;
}
