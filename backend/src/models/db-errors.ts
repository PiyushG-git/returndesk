import { Prisma } from '../generated/prisma/client.js';

/**
 * True when Postgres refused a write because of a unique index (SQLSTATE 23505).
 * Prisma 7 normally reports this as P2002, but depending on the driver-adapter
 * version it can also surface as a raw adapter error, so both shapes are checked.
 */
export function isUniqueViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return true;

  let cause: unknown = error;
  for (let depth = 0; depth < 4 && typeof cause === 'object' && cause !== null; depth++) {
    const candidate = cause as { kind?: unknown; originalCode?: unknown; code?: unknown; cause?: unknown };
    if (candidate.kind === 'UniqueConstraintViolation' || candidate.originalCode === '23505') return true;
    cause = candidate.cause;
  }
  return false;
}
