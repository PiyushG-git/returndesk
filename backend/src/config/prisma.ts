import { PrismaPg } from '@prisma/adapter-pg';
import { type Prisma, PrismaClient } from '../generated/prisma/client.js';
import { env } from './env.js';

/**
 * One Prisma client per process. In production DATABASE_URL points at
 * Supabase's transaction pooler, so many API instances share few connections.
 */
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
});

/** Either the client or an open transaction, so models work in both. */
export type Db = PrismaClient | Prisma.TransactionClient;
