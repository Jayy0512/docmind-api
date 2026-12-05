/**
 * src/config/env.js
 *
 * Loads and validates all environment variables using zod.
 * The app crashes early with a clear message if anything is missing,
 * rather than failing silently at runtime.
 */

import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config(); // loads .env into process.env

// Define the shape and constraints of every variable we need.
const envSchema = z.object({
  PORT: z.string().default('3000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),

  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be 64 hex chars (32 bytes)'),

  GEMINI_EMBEDDING_MODEL: z.string().default('text-embedding-004'),
  GEMINI_ANSWER_MODEL: z.string().default('gemini-1.5-flash-latest'),

  RATE_LIMIT_WINDOW_MS: z.string().default('900000'),
  RATE_LIMIT_MAX: z.string().default('100'),
  AUTH_RATE_LIMIT_WINDOW_MS: z.string().default('900000'),
  AUTH_RATE_LIMIT_MAX: z.string().default('10'),
  KEY_RATE_LIMIT_WINDOW_MS: z.string().default('900000'),
  KEY_RATE_LIMIT_MAX: z.string().default('5'),
  UPLOAD_RATE_LIMIT_WINDOW_MS: z.string().default('900000'),
  UPLOAD_RATE_LIMIT_MAX: z.string().default('10'),

  MAX_FILE_SIZE_BYTES: z.string().default('5242880'),
  MAX_DOCS_PER_USER: z.string().default('20'),
  MAX_TOTAL_BYTES_PER_USER: z.string().default('20971520'),
  MAX_EXTRACTED_TEXT_CHARS: z.string().default('500000'),
  MAX_PDF_PAGES: z.string().default('100'),

  ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
});

// parse() throws a ZodError with a readable message if validation fails.
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌  Invalid environment variables:\n', z.treeifyError(parsed.error));
  process.exit(1); // crash early so we never start with broken config
}

export const env = parsed.data;
