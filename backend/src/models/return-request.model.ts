import type { Db } from '../config/prisma.js';
import type { Prisma, ReturnRequest } from '../generated/prisma/client.js';
import type {
  RequestStatus as DbRequestStatus,
  Resolution as DbResolution,
  ReturnReason as DbReturnReason,
} from '../generated/prisma/enums.js';
import type { RequestStatus, Resolution, ReturnReason } from '../domain/return-request.js';
import { LIVE_STATUSES } from '../domain/return-request.policy.js';
import type { CreateRequestInput, ListQuery } from '../validators/return-request.schemas.js';

/**
 * Data access for return requests. Queries only: every business decision is
 * made by the service and the policy. Removed (soft-deleted) rows are
 * invisible through every function here.
 */

// Compile-time guarantee that the database enums and the domain enums agree.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type EnumsMatch = Assert<
  Same<DbRequestStatus, RequestStatus> & Same<DbReturnReason, ReturnReason> & Same<DbResolution, Resolution>
>;

const VISIBLE = { deletedAt: null } as const;

const DETAIL_INCLUDE = {
  notes: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  events: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  photos: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  feedback: true,
  aiReviews: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
} satisfies Prisma.ReturnRequestInclude;

export type ReturnRequestDetail = Prisma.ReturnRequestGetPayload<{ include: typeof DETAIL_INCLUDE }>;

/**
 * Locks a visible request's row until the surrounding transaction ends
 * (SELECT … FOR UPDATE). Concurrent writers to the same request queue up,
 * so each decision is made on the latest committed state.
 */
export async function lockVisible(
  tx: Prisma.TransactionClient,
  reference: string,
): Promise<{ id: number; status: RequestStatus } | null> {
  const rows = await tx.$queryRaw<{ id: number; status: RequestStatus }[]>`
    SELECT id, status::text AS status
    FROM return_requests
    WHERE reference = ${reference} AND deleted_at IS NULL
    FOR UPDATE`;
  return rows[0] ?? null;
}

export function findDetail(db: Db, reference: string): Promise<ReturnRequestDetail | null> {
  return db.returnRequest.findFirst({ where: { reference, ...VISIBLE }, include: DETAIL_INCLUDE });
}

export function findDetailById(db: Db, id: number): Promise<ReturnRequestDetail> {
  return db.returnRequest.findUniqueOrThrow({ where: { id }, include: DETAIL_INCLUDE });
}

export function findById(db: Db, id: number): Promise<ReturnRequest> {
  return db.returnRequest.findUniqueOrThrow({ where: { id } });
}

/** The live request (rule 3) holding this order + item, if any. */
export async function findLiveReference(
  db: Db,
  orderNumber: string,
  itemSku: string,
  exceptId?: number,
): Promise<string | null> {
  const row = await db.returnRequest.findFirst({
    where: {
      ...VISIBLE,
      orderNumber,
      itemSku,
      status: { in: [...LIVE_STATUSES] },
      ...(exceptId === undefined ? {} : { id: { not: exceptId } }),
    },
    select: { reference: true },
  });
  return row?.reference ?? null;
}

export function create(db: Db, data: CreateRequestInput, now: Date): Promise<ReturnRequest> {
  // status defaults to OPEN and reference to next_return_reference() in the database.
  return db.returnRequest.create({ data: { ...data, createdAt: now, updatedAt: now } });
}

export function update(db: Db, id: number, data: Prisma.ReturnRequestUpdateInput, now: Date) {
  return db.returnRequest.update({ where: { id }, data: { ...data, updatedAt: now } });
}

const SEARCHABLE = ['reference', 'orderNumber', 'customerName', 'customerEmail'] as const;

/**
 * Search, filters, sort and paging in one SQL query plus a count, both using
 * the same WHERE. `contains` becomes ILIKE, served by the trigram indexes.
 */
export async function list(db: Db, query: ListQuery): Promise<{ rows: ReturnRequest[]; total: number }> {
  const where: Prisma.ReturnRequestWhereInput = {
    ...VISIBLE,
    ...(query.status.length ? { status: { in: query.status } } : {}),
    ...(query.reason.length ? { reason: { in: query.reason } } : {}),
    ...(query.q
      ? { OR: SEARCHABLE.map((field) => ({ [field]: { contains: query.q, mode: 'insensitive' } })) }
      : {}),
  };

  const [rows, total] = await Promise.all([
    db.returnRequest.findMany({
      where,
      // id breaks ties, so rows never repeat or vanish between pages
      orderBy: [{ [query.sort]: query.order }, { id: query.order }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    db.returnRequest.count({ where }),
  ]);
  return { rows, total };
}
