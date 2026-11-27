import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? 'postgresql://returndesk:returndesk@localhost:5433/returndesk_test';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    // Every test file shares one database, so files run one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: testDatabaseUrl,
      DIRECT_URL: testDatabaseUrl,
      TEST_DATABASE_URL: testDatabaseUrl,
      STORAGE_DRIVER: 'local',
      LOCAL_STORAGE_DIR: '.uploads-test',
      OPENROUTER_API_KEY: '',
    },
  },
});
