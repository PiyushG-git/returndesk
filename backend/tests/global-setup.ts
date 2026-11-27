import { execSync } from 'node:child_process';
import pg from 'pg';

/**
 * Runs once before the suite: creates the test database if it is missing,
 * then applies every migration to it. The development database is never touched.
 */
export default async function setup() {
  const testUrl = new URL(process.env.TEST_DATABASE_URL!);
  const databaseName = testUrl.pathname.slice(1);

  const adminUrl = new URL(testUrl);
  adminUrl.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [databaseName]);
    if (existing.rowCount === 0) await admin.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await admin.end();
  }

  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DIRECT_URL: testUrl.toString() },
  });
}
