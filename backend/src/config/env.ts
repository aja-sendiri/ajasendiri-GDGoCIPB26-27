export type AuthVerifyMode = 'claims' | 'strict';
export type AiProvider = 'openai-compatible' | 'google' | 'groq';

import { parsePostgresUrl } from '../lib/db-helpers.js';

export interface EnvConfig {
  readonly port: number;
  readonly frontendUrl: string;
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
  readonly supabaseServiceRoleKey: string;
  readonly authVerifyMode: AuthVerifyMode;
  readonly appEncryptionKey: string;
  readonly gmailUser: string;
  readonly gmailAppPassword: string;
  readonly googleClientId: string;
  readonly googleClientSecret: string;
  readonly aiProvider: AiProvider;
  readonly aiBaseUrl: string;
  readonly aiApiKey: string;
  readonly aiModel: string;
  readonly aiMaxSteps: number;
  readonly workerPollIntervalMs: number;
  readonly workerLeaseSeconds: number;
  readonly workerConcurrency: number;
  readonly chatDailyRunLimit: number;
  readonly chatBurstRunLimitPerMin: number;
}

const DEFAULT_AI_MAX_STEPS = 6;
const MIN_AI_MAX_STEPS = 1;
const MAX_AI_MAX_STEPS = 12;

const DEFAULT_WORKER_POLL_INTERVAL_MS = 1000;
const MIN_WORKER_POLL_INTERVAL_MS = 100;
const MAX_WORKER_POLL_INTERVAL_MS = 60_000;

const DEFAULT_WORKER_LEASE_SECONDS = 120;
const MIN_WORKER_LEASE_SECONDS = 15;
const MAX_WORKER_LEASE_SECONDS = 3_600;

const DEFAULT_WORKER_CONCURRENCY = 2;
const MIN_WORKER_CONCURRENCY = 1;
const MAX_WORKER_CONCURRENCY = 20;

const DEFAULT_CHAT_DAILY_RUN_LIMIT = 50;
const MIN_CHAT_DAILY_RUN_LIMIT = 1;
const MAX_CHAT_DAILY_RUN_LIMIT = 1_000;

const DEFAULT_CHAT_BURST_RUN_LIMIT_PER_MIN = 10;
const MIN_CHAT_BURST_RUN_LIMIT_PER_MIN = 1;
const MAX_CHAT_BURST_RUN_LIMIT_PER_MIN = 120;

function parsePort(rawPort: string | undefined): number {
  const parsed = Number(rawPort ?? 3000);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    return 3000;
  }
  return parsed;
}

function parseAuthVerifyMode(rawMode: string | undefined): AuthVerifyMode {
  const trimmed = rawMode?.trim() ?? '';
  if (trimmed === '' || trimmed === 'claims') {
    return 'claims';
  }
  if (trimmed === 'strict') {
    return 'strict';
  }
  throw new Error('AUTH_VERIFY_MODE must be either "claims" or "strict".');
}

function parseAiProvider(rawProvider: string | undefined): AiProvider {
  const trimmed = rawProvider?.trim() ?? '';
  if (trimmed === '' || trimmed === 'openai-compatible') {
    return 'openai-compatible';
  }
  if (trimmed === 'google' || trimmed === 'groq') {
    return trimmed;
  }
  throw new Error('AI_PROVIDER must be one of "openai-compatible", "google", or "groq".');
}

function parseAiBaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim() ?? '';
  if (trimmed === '') {
    return '';
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('AI_BASE_URL must be a valid HTTP or HTTPS URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('AI_BASE_URL must use http or https protocol.');
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error('AI_BASE_URL must not contain embedded credentials.');
  }

  if (parsed.search !== '' || parsed.hash !== '') {
    throw new Error('AI_BASE_URL must not contain query parameters or fragments.');
  }

  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

function parseBoundedInt(
  name: string,
  rawValue: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const trimmed = rawValue?.trim() ?? '';
  if (trimmed === '') {
    return fallback;
  }

  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }

  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }

  return parsed;
}

function isValidEncryptionKey(raw: string): boolean {
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return true;
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
    return false;
  }
  const decoded = Buffer.from(raw, 'base64');
  return decoded.length === 32 && decoded.toString('base64') === raw;
}

function parseAppEncryptionKey(rawKey: string | undefined): string {
  const trimmed = rawKey?.trim() ?? '';
  if (trimmed === '') {
    return '';
  }
  if (!isValidEncryptionKey(trimmed)) {
    throw new Error(
      'APP_ENCRYPTION_KEY must decode to exactly 32 bytes from 64-char hex or canonical base64.',
    );
  }
  return trimmed;
}

export function loadEnvConfig(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  return {
    port: parsePort(source.PORT),
    frontendUrl: source.FRONTEND_URL ?? 'http://localhost:5173',
    supabaseUrl: source.SUPABASE_URL?.trim() ?? '',
    supabaseAnonKey: source.SUPABASE_ANON_KEY?.trim() ?? '',
    supabaseServiceRoleKey: source.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '',
    authVerifyMode: parseAuthVerifyMode(source.AUTH_VERIFY_MODE),
    appEncryptionKey: parseAppEncryptionKey(source.APP_ENCRYPTION_KEY),
    gmailUser: source.GMAIL_USER?.trim() ?? '',
    gmailAppPassword: source.GMAIL_APP_PASSWORD?.replace(/\s+/g, '') ?? '',
    googleClientId: source.GOOGLE_CLIENT_ID?.trim() ?? '',
    googleClientSecret: source.GOOGLE_CLIENT_SECRET?.trim() ?? '',
    aiProvider: parseAiProvider(source.AI_PROVIDER),
    aiBaseUrl: parseAiBaseUrl(source.AI_BASE_URL),
    aiApiKey: source.AI_API_KEY?.trim() ?? '',
    aiModel: source.AI_MODEL?.trim() ?? '',
    aiMaxSteps: parseBoundedInt(
      'AI_MAX_STEPS',
      source.AI_MAX_STEPS,
      DEFAULT_AI_MAX_STEPS,
      MIN_AI_MAX_STEPS,
      MAX_AI_MAX_STEPS,
    ),
    workerPollIntervalMs: parseBoundedInt(
      'WORKER_POLL_INTERVAL_MS',
      source.WORKER_POLL_INTERVAL_MS,
      DEFAULT_WORKER_POLL_INTERVAL_MS,
      MIN_WORKER_POLL_INTERVAL_MS,
      MAX_WORKER_POLL_INTERVAL_MS,
    ),
    workerLeaseSeconds: parseBoundedInt(
      'WORKER_LEASE_SECONDS',
      source.WORKER_LEASE_SECONDS,
      DEFAULT_WORKER_LEASE_SECONDS,
      MIN_WORKER_LEASE_SECONDS,
      MAX_WORKER_LEASE_SECONDS,
    ),
    workerConcurrency: parseBoundedInt(
      'WORKER_CONCURRENCY',
      source.WORKER_CONCURRENCY,
      DEFAULT_WORKER_CONCURRENCY,
      MIN_WORKER_CONCURRENCY,
      MAX_WORKER_CONCURRENCY,
    ),
    chatDailyRunLimit: parseBoundedInt(
      'CHAT_DAILY_RUN_LIMIT',
      source.CHAT_DAILY_RUN_LIMIT,
      DEFAULT_CHAT_DAILY_RUN_LIMIT,
      MIN_CHAT_DAILY_RUN_LIMIT,
      MAX_CHAT_DAILY_RUN_LIMIT,
    ),
    chatBurstRunLimitPerMin: parseBoundedInt(
      'CHAT_BURST_RUN_LIMIT_PER_MIN',
      source.CHAT_BURST_RUN_LIMIT_PER_MIN,
      DEFAULT_CHAT_BURST_RUN_LIMIT_PER_MIN,
      MIN_CHAT_BURST_RUN_LIMIT_PER_MIN,
      MAX_CHAT_BURST_RUN_LIMIT_PER_MIN,
    ),
  };
}

export const env: EnvConfig = loadEnvConfig(process.env);

export function isCryptoConfigured(config: EnvConfig = env): boolean {
  return config.appEncryptionKey !== '';
}

export function isSupabaseConfigured(config: EnvConfig = env): boolean {
  return config.supabaseUrl !== '' && config.supabaseServiceRoleKey !== '';
}

export function isDatabaseConfigured(source: NodeJS.ProcessEnv = process.env): boolean {
  return parsePostgresUrl(source.DATABASE_URL).ok;
}

export function isAiConfigured(config: EnvConfig = env): boolean {
  if (config.aiApiKey === '' || config.aiModel === '') {
    return false;
  }
  if (config.aiProvider === 'openai-compatible' && config.aiBaseUrl === '') {
    return false;
  }
  return true;
}
