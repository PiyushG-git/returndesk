import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// The Prisma CLI does not read .env on its own; Node can.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // CLI commands (migrate, seed) use the direct connection: migrations need a
    // real session, which a transaction pooler such as Supavisor :6543 does not give.
    // The running API connects through DATABASE_URL instead (see src/config/prisma.ts).
    url: process.env.DIRECT_URL,
  },
});
