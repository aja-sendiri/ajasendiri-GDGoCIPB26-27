import { z } from 'zod';
import { env } from '../config/env.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
export const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const TIMEOUT_MS = 30_000;

const codeResponseSchema = z.object({
  refresh_token: z.string().min(1),
  scope: z.string(),
  id_token: z.string(),
});
const accessTokenSchema = z.object({ access_token: z.string().min(1) });
const idTokenClaimsSchema = z.object({ email: z.email(), email_verified: z.literal(true) });
const oauthErrorSchema = z.object({ error: z.string() });
const sentMessageSchema = z.object({ id: z.string().min(1) });

export class GmailReconnectError extends Error {
  public constructor() {
    super('Koneksi Gmail terputus. Hubungkan ulang Gmail di halaman Pengaturan.');
    this.name = 'GmailReconnectError';
  }
}

export interface GoogleGrant {
  readonly email: string;
  readonly refreshToken: string;
  readonly grantedScopes: readonly string[];
}

export function hasGmailReadonlyScope(scopes: readonly string[]): boolean {
  return scopes.includes(GMAIL_READONLY_SCOPE);
}

export function isGoogleConfigured(): boolean {
  return env.googleClientId !== '' && env.googleClientSecret !== '' && env.appEncryptionKey !== '';
}

function redirectUri(): string {
  return new URL('/settings/gmail', env.frontendUrl).toString();
}

export function buildGoogleAuthUrl(state: string): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: `openid email ${GMAIL_SEND_SCOPE} ${GMAIL_READONLY_SCOPE}`,
    access_type: 'offline',
    prompt: 'consent select_account',
    state,
  }).toString();
  return url.toString();
}

async function postForm(url: string, form: Record<string, string>): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

export async function exchangeGoogleCode(code: string): Promise<GoogleGrant | null> {
  const response = await postForm(TOKEN_URL, {
    grant_type: 'authorization_code',
    code,
    client_id: env.googleClientId,
    client_secret: env.googleClientSecret,
    redirect_uri: redirectUri(),
  });
  if (!response.ok) return null;

  const token = codeResponseSchema.safeParse(await response.json());
  if (!token.success) return null;
  const grantedScopes = Array.from(
    new Set(token.data.scope.split(/\s+/).filter((scope) => scope !== '')),
  );
  if (!grantedScopes.includes(GMAIL_SEND_SCOPE)) return null;

  const encodedClaims = token.data.id_token.split('.')[1] ?? '';
  const claims = idTokenClaimsSchema.parse(
    JSON.parse(Buffer.from(encodedClaims, 'base64url').toString('utf8')),
  );
  return { email: claims.email, refreshToken: token.data.refresh_token, grantedScopes };
}

export async function revokeGoogleToken(refreshToken: string): Promise<void> {
  const response = await postForm(REVOKE_URL, { token: refreshToken });
  if (!response.ok) throw new Error(`Google token revoke failed with status ${response.status}.`);
}

export async function refreshAccessToken(refreshToken: string): Promise<string> {
  const response = await postForm(TOKEN_URL, {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: env.googleClientId,
    client_secret: env.googleClientSecret,
  });
  const body: unknown = await response.json().catch(() => null);
  if (oauthErrorSchema.safeParse(body).data?.error === 'invalid_grant') {
    throw new GmailReconnectError();
  }
  if (!response.ok) throw new Error(`Google token refresh failed with status ${response.status}.`);
  return accessTokenSchema.parse(body).access_token;
}

export async function sendGmailApiMessage(refreshToken: string, message: Buffer): Promise<string> {
  const accessToken = await refreshAccessToken(refreshToken);
  const response = await fetch(SEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: message.toString('base64url') }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401) throw new GmailReconnectError();
  if (!response.ok) throw new Error(`Gmail API send failed with status ${response.status}.`);
  return sentMessageSchema.parse(await response.json()).id;
}
