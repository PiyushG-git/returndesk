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

  // Photo storage: 'local' (a folder; development and tests) or 'supabase' (production).
  STORAGE_DRIVER: z.enum(['local', 'supabase']).default('local'),
  LOCAL_STORAGE_DIR: z.string().default('.uploads'),
  SUPABASE_URL: z.url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_BUCKET: z.string().default('return-photos'),

  // AI review and assistant through any OpenAI-compatible API (Groq, OpenRouter, ...).
  // Optional: without a key and model the AI features answer 503 AI_NOT_CONFIGURED
  // and the rest of the app works normally.
  AI_BASE_URL: z.url().default('https://api.groq.com/openai/v1'),
  AI_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().min(1).optional(),
}).superRefine((value, ctx) => {
  if (value.STORAGE_DRIVER === 'supabase' && (!value.SUPABASE_URL || !value.SUPABASE_SERVICE_ROLE_KEY)) {
    ctx.addIssue({
      code: 'custom',
      path: ['SUPABASE_SERVICE_ROLE_KEY'],
      message: 'STORAGE_DRIVER=supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
    });
  }
});

// An empty value (e.g. `AI_API_KEY=`) means "not set".
const provided = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ''));
const parsed = EnvSchema.safeParse(provided);

if (!parsed.success) {
  console.error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}

export const env = parsed.data;
