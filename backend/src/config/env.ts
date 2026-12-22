export type AuthVerifyMode = 'claims' | 'strict';

export interface EnvConfig {
  readonly port: number;
  readonly frontendUrl: string;
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
  readonly supabaseServiceRoleKey: string;
  readonly authVerifyMode: AuthVerifyMode;
  readonly appEncryptionKey: string;
}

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

export const env: EnvConfig = {
  port: parsePort(process.env.PORT),
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  supabaseUrl: process.env.SUPABASE_URL?.trim() ?? '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY?.trim() ?? '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '',
  authVerifyMode: parseAuthVerifyMode(process.env.AUTH_VERIFY_MODE),
  appEncryptionKey: parseAppEncryptionKey(process.env.APP_ENCRYPTION_KEY),
};

export function isCryptoConfigured(): boolean {
  return env.appEncryptionKey !== '';
}
