import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { app } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { decryptSecret, encryptSecret } from '../../src/lib/crypto.js';
import { exchangeGoogleCode, GmailReconnectError } from '../../src/lib/google-oauth.js';
import { sendEmail } from '../../src/lib/mailer.js';
import type {
  GmailConnectionDto,
  GmailRepository,
  GoogleClient,
} from '../../src/modules/gmail/gmail.dto.js';
import { toGmailStatusResource } from '../../src/modules/gmail/gmail.resource.js';
import {
  connectGmail,
  createGmailAuthUrl,
  createGmailState,
  disconnectGmail,
} from '../../src/modules/gmail/gmail.service.js';

const USER_ID = '00000000-0000-4000-8000-00000000000a';
const OTHER_USER_ID = '00000000-0000-4000-8000-00000000000b';
const SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const originalEnv = { ...env };
const originalFetch = globalThis.fetch;

beforeEach(() => {
  Object.assign(env, {
    googleClientId: 'client-id',
    googleClientSecret: 'client-secret',
    appEncryptionKey: 'ab'.repeat(32),
    frontendUrl: 'http://localhost:5173',
  });
});

afterEach(() => {
  Object.assign(env, originalEnv);
  globalThis.fetch = originalFetch;
});

function setup(options: { grant?: null; revokeError?: Error } = {}) {
  const rows = new Map<string, GmailConnectionDto>();
  const revoked: string[] = [];
  const repo: GmailRepository = {
    find: async (userId) => rows.get(userId) ?? null,
    async save(userId, connection) {
      rows.set(userId, connection);
    },
    async remove(userId) {
      rows.delete(userId);
    },
  };
  const google: GoogleClient = {
    exchangeCode: async () =>
      options.grant === null ? null : { email: 'toko@example.com', refreshToken: 'refresh-1' },
    async revokeToken(token) {
      if (options.revokeError !== undefined) throw options.revokeError;
      revoked.push(token);
    },
  };
  return { rows, revoked, repo, google };
}

function stubFetch(responses: readonly Response[]) {
  const queue = [...responses];
  const requests: { url: string; body: string }[] = [];
  globalThis.fetch = Object.assign(
    async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({ url: String(input), body: String(init?.body) });
      const next = queue.shift();
      if (next === undefined) throw new Error('Unexpected fetch call');
      return next;
    },
    { preconnect: originalFetch.preconnect },
  );
  return requests;
}

function idToken(claims: Record<string, unknown>): string {
  return `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;
}

describe('gmail connection', () => {
  test('builds a Google URL that only asks to send email', () => {
    const url = new URL(createGmailAuthUrl(USER_ID));
    expect(url.host).toBe('accounts.google.com');
    expect(url.searchParams.get('scope')).toBe(`openid email ${SEND_SCOPE}`);
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5173/settings/gmail');
  });

  test('stores the refresh token encrypted and never returns it', async () => {
    const { rows, repo, google } = setup();
    const connection = await connectGmail(
      USER_ID,
      { code: 'code', state: createGmailState(USER_ID) },
      repo,
      google,
    );
    const stored = rows.get(USER_ID)?.refresh_token_encrypted ?? '';
    expect(stored).not.toContain('refresh-1');
    expect(decryptSecret(stored)).toBe('refresh-1');
    expect(toGmailStatusResource(connection, true)).toEqual({
      available: true,
      email: 'toko@example.com',
    });
  });

  test('rejects forged, expired, and other users state', async () => {
    const { rows, repo, google } = setup();
    for (const state of [
      'forged',
      createGmailState(OTHER_USER_ID),
      createGmailState(USER_ID, Date.now() - 1),
    ]) {
      await expect(connectGmail(USER_ID, { code: 'code', state }, repo, google)).rejects.toThrow(
        'tidak valid atau kedaluwarsa',
      );
    }
    expect(rows.size).toBe(0);
  });

  test('saves nothing when the send permission was not granted', async () => {
    const { rows, repo, google } = setup({ grant: null });
    await expect(
      connectGmail(USER_ID, { code: 'code', state: createGmailState(USER_ID) }, repo, google),
    ).rejects.toThrow('izin mengirim email');
    expect(rows.size).toBe(0);
  });

  test('disconnects even when Google fails to revoke the token', async () => {
    for (const revokeError of [undefined, new Error('offline')]) {
      const { rows, revoked, repo, google } = setup(
        revokeError === undefined ? {} : { revokeError },
      );
      rows.set(USER_ID, {
        email: 'toko@example.com',
        refresh_token_encrypted: encryptSecret('refresh-1'),
      });
      await disconnectGmail(USER_ID, repo, google);
      expect(rows.size).toBe(0);
      expect(revoked).toEqual(revokeError === undefined ? ['refresh-1'] : []);
    }
  });

  test('requires a signed-in user', async () => {
    for (const [method, path] of [
      ['GET', '/api/gmail'],
      ['POST', '/api/gmail/auth-url'],
      ['POST', '/api/gmail/connect'],
      ['DELETE', '/api/gmail'],
    ] as const) {
      expect((await app.request(path, { method })).status).toBe(401);
    }
  });
});

describe('google client', () => {
  test('rejects a grant without the send permission', async () => {
    const id_token = idToken({ email: 'toko@example.com', email_verified: true });
    stubFetch([
      Response.json({ refresh_token: 'refresh-1', id_token, scope: 'openid email' }),
      Response.json({ refresh_token: 'refresh-1', id_token, scope: `openid email ${SEND_SCOPE}` }),
    ]);
    expect(await exchangeGoogleCode('code')).toBeNull();
    expect(await exchangeGoogleCode('code')).toEqual({
      email: 'toko@example.com',
      refreshToken: 'refresh-1',
    });
  });

  test('sends the message through the connected Gmail', async () => {
    const requests = stubFetch([
      Response.json({ access_token: 'access-1' }),
      Response.json({ id: 'gmail-message-1' }),
    ]);
    const id = await sendEmail({
      to: 'supplier@example.com',
      fromName: 'Toko Contoh',
      subject: 'Pesanan',
      text: 'Halo',
      messageKey: 'job-1',
      gmail: { email: 'toko@example.com', refreshTokenEncrypted: encryptSecret('refresh-1') },
    });
    expect(id).toBe('gmail-message-1');
    const { raw } = JSON.parse(requests[1]?.body ?? '{}') as { raw: string };
    const message = Buffer.from(raw, 'base64url').toString('utf8');
    expect(message).toContain('From: Toko Contoh <toko@example.com>');
    expect(message).toContain('To: supplier@example.com');
  });

  test('reports a revoked connection as reconnect needed', async () => {
    stubFetch([Response.json({ error: 'invalid_grant' }, { status: 400 })]);
    await expect(
      sendEmail({
        to: 'supplier@example.com',
        fromName: 'Toko Contoh',
        subject: 'Pesanan',
        text: 'Halo',
        messageKey: 'job-1',
        gmail: { email: 'toko@example.com', refreshTokenEncrypted: encryptSecret('refresh-1') },
      }),
    ).rejects.toBeInstanceOf(GmailReconnectError);
  });
});
