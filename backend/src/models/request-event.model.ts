import type { Db } from '../config/prisma.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor, RequestStatus } from '../domain/return-request.js';

export type FieldChanges = Record<string, { from: unknown; to: unknown }>;

export type NewEvent =
  | { type: 'CREATED' }
  | { type: 'REMOVED' }
  | { type: 'STATUS_CHANGED'; fromStatus: RequestStatus; toStatus: RequestStatus }
  | { type: 'DETAILS_CORRECTED'; changes: FieldChanges };

/** Appends one entry to the request's history. Append-only, like notes. */
export function append(db: Db, requestId: number, event: NewEvent, actor: Actor, now: Date) {
  return db.requestEvent.create({
    data: {
      requestId,
      type: event.type,
      fromStatus: event.type === 'STATUS_CHANGED' ? event.fromStatus : null,
      toStatus: event.type === 'STATUS_CHANGED' ? event.toStatus : null,
      changes: event.type === 'DETAILS_CORRECTED' ? (event.changes as Prisma.InputJsonObject) : undefined,
      actorKind: actor.kind,
      actorName: actor.name,
      createdAt: now,
    },
  });
}
