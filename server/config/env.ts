import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const ENV_FILE_PATH = path.resolve(ROOT_DIR, '.env');

if (!process.env.VITEST && fs.existsSync(ENV_FILE_PATH) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(ENV_FILE_PATH);
  } catch {
    // Ignore optional .env load failures
  }
}

function getCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

export const ENV = {
  ROOT_DIR,
  FRONTEND_DIR: path.resolve(ROOT_DIR, 'frontend'),
  FRONTEND_DIST: path.resolve(ROOT_DIR, 'frontend', 'dist'),
  IS_PROD: process.env.NODE_ENV === 'production',
  PORT: Number(getCliArg('--port') || process.env.PORT || 3000),
  HOST: getCliArg('--host') || '0.0.0.0',
  get DATA_GOV_IN_API_KEY() {
    return process.env.DATA_GOV_IN_API_KEY?.trim() || '';
  },
  get GNANI_API_KEY() {
    return process.env.GNANI_API_KEY?.trim() || '';
  },
  get GEMINI_API_KEY() {
    return process.env.GEMINI_API_KEY?.trim() || '';
  },
  get GEMINI_NLU_MODEL() {
    return process.env.GEMINI_NLU_MODEL?.trim() || '';
  },
  get GEMINI_EXPLANATION_MODEL() {
    return process.env.GEMINI_EXPLANATION_MODEL?.trim() || '';
  },
  get GEMINI_EMBEDDING_MODEL() {
    return process.env.GEMINI_EMBEDDING_MODEL?.trim() || '';
  },
  get GEMINI_TIMEOUT_MS() {
    return Math.max(3000, Number(process.env.GEMINI_TIMEOUT_MS || 30000));
  },
  get GEMINI_DAILY_MAX_REQUESTS() {
    const val = Number(process.env.GEMINI_DAILY_MAX_REQUESTS ?? 400);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 400;
  },
  get GEMINI_DAILY_MAX_TOKENS() {
    const val = Number(process.env.GEMINI_DAILY_MAX_TOKENS ?? 250000);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 250000;
  },
  get GEMINI_RESPONSE_CACHE_TTL_MS() {
    const val = Number(process.env.GEMINI_RESPONSE_CACHE_TTL_MS ?? 3600000);
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 3600000;
  },
  get SERVICE_NAVIGATOR_ENABLED() {
    return process.env.SERVICE_NAVIGATOR_ENABLED?.trim().toLowerCase() === 'true';
  },
  get SERVICE_ALLOW_DEV_DEMO_JOURNEY() {
    return process.env.SERVICE_ALLOW_DEV_DEMO_JOURNEY?.trim().toLowerCase() === 'true';
  },
  get SERVICE_SESSION_TTL_HOURS() {
    return Math.max(1, Number(process.env.SERVICE_SESSION_TTL_HOURS || 72));
  },
  get SERVICE_SESSION_RETENTION_DAYS() {
    return Math.max(7, Number(process.env.SERVICE_SESSION_RETENTION_DAYS || 90));
  },
  get SERVICE_AUDIT_RETENTION_DAYS() {
    return Math.max(30, Number(process.env.SERVICE_AUDIT_RETENTION_DAYS || 180));
  },
  get SERVICE_COOKIE_SECRET() {
    return process.env.SERVICE_COOKIE_SECRET?.trim() || '';
  },
  get ADMIN_API_KEY() {
    return process.env.ADMIN_API_KEY?.trim() || '';
  },
  get CORS_ALLOWED_ORIGINS(): string[] {
    const raw = process.env.CORS_ALLOWED_ORIGINS?.trim();
    if (!raw) return [];
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  },
  MANDI_DATA_CRON: process.env.MANDI_DATA_CRON || '0 0 6 * * *',
  MANDI_DATA_ZONE: process.env.MANDI_DATA_ZONE || 'Asia/Kolkata',
  MANDI_DATA_SCHEDULE_ENABLED: process.env.MANDI_DATA_SCHEDULE_ENABLED !== 'false',
  GRIEVANCE_RETENTION_DAYS: Math.max(30, Number(process.env.GRIEVANCE_RETENTION_DAYS || 365)),
};
