import { z } from 'zod';

/**
 * Every environment variable the API reads, validated once at startup.
 * A misconfigured deploy fails fast with a readable message instead of
 * failing later on the first request that touches the missing value.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  // Runtime connection (Supabase: the transaction pooler on port 6543).
  DATABASE_URL: z
    .string({ error: 'DATABASE_URL is required.' })
    .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL must be a postgres:// connection string.'),
  // Comma-separated browser origins allowed to call the API (the frontend URL).
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}

export const env = parsed.data;
