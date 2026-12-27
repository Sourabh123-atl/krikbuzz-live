import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env if present (monorepo root is 4 levels up from apps/api/src/config)
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseOrigins = (raw: string | undefined): string[] =>
  (raw ?? 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  PORT: Number(process.env.PORT ?? 4000),
  DATABASE_URL: process.env.DATABASE_URL ?? '',
  JWT_SECRET:
    process.env.JWT_SECRET ??
    (process.env.NODE_ENV === 'production'
      ? ''
      : 'krikbuzz-local-dev-secret-change-in-production'),
  COOKIE_DOMAIN: process.env.COOKIE_DOMAIN || undefined,
  ALLOWED_ORIGINS: parseOrigins(process.env.ALLOWED_ORIGINS),
  SIMULATOR_ENABLED: (process.env.SIMULATOR_ENABLED ?? 'true') === 'true',
  SIMULATOR_INTERVAL_MS: Math.max(250, Number(process.env.SIMULATOR_INTERVAL_MS ?? 2000)),
  SIMULATOR_MODE: (process.env.SIMULATOR_MODE ?? 'realistic') as 'realistic' | 'deterministic',
  SIMULATOR_OVERS_PER_INNINGS: Math.max(
    1,
    Math.min(20, Number(process.env.SIMULATOR_OVERS_PER_INNINGS ?? 20))
  ),
  REDIS_URL: process.env.REDIS_URL || undefined,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  GROQ_API_KEY: process.env.GROQ_API_KEY || undefined,
  GROQ_MODEL: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
  CRICKET_PROVIDER: (process.env.CRICKET_PROVIDER || '') as '' | 'cricapi' | 'entitysport' | 'sportmonks',
  CRICKET_API_KEY: process.env.CRICKET_API_KEY || undefined,
  CRICKET_API_BASE_URL: process.env.CRICKET_API_BASE_URL || undefined,
  FRONTEND_URL:
    process.env.FRONTEND_URL ??
    (process.env.NODE_ENV === 'production' ? 'https://krikbuzz-live-tawny.vercel.app' : ''),
};

if (!env.DATABASE_URL) {
  console.warn('[env] Warning: DATABASE_URL is not set.');
}
if (env.NODE_ENV === 'production' && !env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production.');
}
