import type { Db } from '../config/prisma.js';
import type { RequestNote } from '../generated/prisma/client.js';

/** Notes are append-only: there is deliberately no update or delete here (a trigger forbids both). */
export function create(
  db: Db,
  requestId: number,
  body: string,
  author: string | null,
  now: Date,
): Promise<RequestNote> {
  return db.requestNote.create({ data: { requestId, body, author, createdAt: now } });
}
