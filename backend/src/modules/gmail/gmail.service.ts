import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { decryptSecret, encryptSecret } from '../../lib/crypto.js';
import {
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  isGoogleConfigured,
  revokeGoogleToken,
} from '../../lib/google-oauth.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  ConnectGmailDto,
  GmailConnectionDto,
  GmailRepository,
  GoogleClient,
} from './gmail.dto.js';

const STATE_TTL_MS = 10 * 60 * 1000;

const stateSchema = z.object({ user_id: z.string(), expires_at: z.number() });
const connectionRowSchema = z.object({ email: z.string(), refresh_token_encrypted: z.string() });

function failQuery(action: string, message: string): never {
  console.error(`Failed to ${action}:`, message);
  throw new AppException(500, 'Terjadi kesalahan pada server. Silakan coba lagi.');
}

export const supabaseGmailRepository: GmailRepository = {
  async find(userId) {
    const { data, error } = await getSupabaseAdmin()
      .from('gmail_connections')
      .select('email, refresh_token_encrypted')
      .eq('user_id', userId)
      .maybeSingle();
    if (error !== null) failQuery('find gmail connection', error.message);
    return data === null ? null : connectionRowSchema.parse(data);
  },

  async save(userId, connection) {
    const { error } = await getSupabaseAdmin()
      .from('gmail_connections')
      .upsert({ user_id: userId, ...connection }, { onConflict: 'user_id' });
    if (error !== null) failQuery('save gmail connection', error.message);
  },

  async remove(userId) {
    const { error } = await getSupabaseAdmin()
      .from('gmail_connections')
      .delete()
      .eq('user_id', userId);
    if (error !== null) failQuery('remove gmail connection', error.message);
  },
};

const googleClient: GoogleClient = {
  exchangeCode: exchangeGoogleCode,
  revokeToken: revokeGoogleToken,
};

function assertConfigured(): void {
  if (!isGoogleConfigured()) {
    throw new AppException(503, 'Koneksi Gmail belum tersedia di server ini.');
  }
}

function isValidState(state: string, userId: string): boolean {
  try {
    const parsed = stateSchema.parse(JSON.parse(decryptSecret(state)));
    return parsed.user_id === userId && parsed.expires_at > Date.now();
  } catch {
    return false;
  }
}

export function createGmailState(userId: string, expiresAt = Date.now() + STATE_TTL_MS): string {
  return encryptSecret(JSON.stringify({ user_id: userId, expires_at: expiresAt }));
}

export function createGmailAuthUrl(userId: string): string {
  assertConfigured();
  return buildGoogleAuthUrl(createGmailState(userId));
}

export async function getGmailConnection(
  userId: string,
  repo: GmailRepository = supabaseGmailRepository,
): Promise<GmailConnectionDto | null> {
  return repo.find(userId);
}

export async function connectGmail(
  userId: string,
  input: ConnectGmailDto,
  repo: GmailRepository = supabaseGmailRepository,
  google: GoogleClient = googleClient,
): Promise<GmailConnectionDto> {
  assertConfigured();
  if (!isValidState(input.state, userId)) {
    throw new AppException(400, 'Sesi koneksi Gmail tidak valid atau kedaluwarsa. Silakan ulangi.');
  }

  const grant = await google.exchangeCode(input.code);
  if (grant === null) {
    throw new AppException(
      400,
      'Gmail belum terhubung. Ulangi dan pastikan izin mengirim email dicentang.',
    );
  }

  const connection = {
    email: grant.email,
    refresh_token_encrypted: encryptSecret(grant.refreshToken),
  };
  await repo.save(userId, connection);
  return connection;
}

export async function disconnectGmail(
  userId: string,
  repo: GmailRepository = supabaseGmailRepository,
  google: GoogleClient = googleClient,
): Promise<void> {
  const connection = await repo.find(userId);
  if (connection === null) return;

  await repo.remove(userId);
  try {
    await google.revokeToken(decryptSecret(connection.refresh_token_encrypted));
  } catch (error: unknown) {
    console.error('Failed to revoke Gmail token:', error instanceof Error ? error.message : error);
  }
}
