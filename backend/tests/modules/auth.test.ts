import { describe, expect, test } from 'bun:test';
import { app } from '../../src/app.js';
import { AppException } from '../../src/exceptions/app-exception.js';
import type {
  AuthAuditLogInputDto,
  AuthRepository,
  ProfileRowDto,
  ProfileUpdatePayloadDto,
} from '../../src/modules/auth/auth.dto.js';
import { updateProfileSchema } from '../../src/modules/auth/auth.request.js';
import { toProfileResource, toSessionResource } from '../../src/modules/auth/auth.resource.js';
import { getProfile, recordLogout, updateProfile } from '../../src/modules/auth/auth.service.js';

function makeProfileRow(overrides: Partial<ProfileRowDto> = {}): ProfileRowDto {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    full_name: 'Budi Santoso',
    business_name: 'Kopi Nusantara',
    avatar_url: 'https://example.com/avatar.png',
    notify_in_app: true,
    notify_email: true,
    created_at: '2026-12-21T07:15:00.000Z',
    updated_at: '2026-12-21T07:15:00.000Z',
    ...overrides,
  };
}

function createFakeAuthRepo(initialProfile: ProfileRowDto | null) {
  let profile = initialProfile;
  const auditLogs: AuthAuditLogInputDto[] = [];
  const updateCalls: ProfileUpdatePayloadDto[] = [];
  const signedOutTokens: string[] = [];

  const repo: AuthRepository = {
    async findProfileById(userId) {
      if (profile === null || profile.id !== userId) {
        return null;
      }
      return profile;
    },
    async updateProfileById(userId, updates) {
      updateCalls.push(updates);
      if (profile === null || profile.id !== userId) {
        return null;
      }
      profile = {
        ...profile,
        ...(updates.full_name !== undefined ? { full_name: updates.full_name } : {}),
        ...(updates.business_name !== undefined ? { business_name: updates.business_name } : {}),
        ...(updates.notify_in_app !== undefined ? { notify_in_app: updates.notify_in_app } : {}),
        ...(updates.notify_email !== undefined ? { notify_email: updates.notify_email } : {}),
        updated_at: '2026-12-21T08:00:00.000Z',
      };
      return profile;
    },
    async recordAuditLog(entry) {
      auditLogs.push(entry);
    },
    async signOutUser(accessToken) {
      signedOutTokens.push(accessToken);
    },
  };

  return { repo, auditLogs, updateCalls, signedOutTokens };
}

describe('auth module', () => {
  test('updateProfileSchema validates trimmed fields and requires at least one field', () => {
    const single = updateProfileSchema.safeParse({ full_name: '  Siti Aminah  ' });
    expect(single.success).toBe(true);
    if (single.success) {
      expect(single.data.full_name).toBe('Siti Aminah');
      expect(single.data.business_name).toBeUndefined();
    }

    const both = updateProfileSchema.safeParse({
      full_name: 'Siti Aminah',
      business_name: 'Warung Maju',
    });
    expect(both.success).toBe(true);

    expect(updateProfileSchema.safeParse({}).success).toBe(false);
    expect(updateProfileSchema.safeParse({ full_name: '   ' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ business_name: '' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ full_name: 'a'.repeat(121) }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ business_name: 'b'.repeat(121) }).success).toBe(false);

    const prefs = updateProfileSchema.safeParse({ notify_email: false });
    expect(prefs.success).toBe(true);
    expect(updateProfileSchema.safeParse({ notify_in_app: 'false' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ notify_email: null }).success).toBe(false);
  });

  test('toProfileResource strips sensitive fields and toSessionResource maps user', () => {
    const rowWithSecret = {
      ...makeProfileRow(),
      telegram_link_token: 'super-secret-link-token',
      telegram_chat_id: '123456789',
    };
    const resource = toProfileResource(rowWithSecret);

    expect(resource).toEqual({
      id: '22222222-2222-4222-8222-222222222222',
      full_name: 'Budi Santoso',
      business_name: 'Kopi Nusantara',
      avatar_url: 'https://example.com/avatar.png',
      notify_in_app: true,
      notify_email: true,
      created_at: '2026-12-21T07:15:00.000Z',
      updated_at: '2026-12-21T07:15:00.000Z',
    });
    expect('telegram_link_token' in resource).toBe(false);
    expect('telegram_chat_id' in resource).toBe(false);

    const session = toSessionResource({
      id: '22222222-2222-4222-8222-222222222222',
      email: 'budi@example.com',
      role: 'authenticated',
    });
    expect(session).toEqual({
      id: '22222222-2222-4222-8222-222222222222',
      email: 'budi@example.com',
      role: 'authenticated',
    });
  });

  test('getProfile returns row or throws 404 when missing', async () => {
    const { repo } = createFakeAuthRepo(makeProfileRow());
    const found = await getProfile('22222222-2222-4222-8222-222222222222', repo);
    expect(found.business_name).toBe('Kopi Nusantara');

    let caught: unknown;
    try {
      await getProfile('99999999-9999-4999-8999-999999999999', repo);
    } catch (error: unknown) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AppException);
    if (caught instanceof AppException) {
      expect(caught.statusCode).toBe(404);
      expect(caught.message).toBe('Profile not found');
    }
  });

  test('updateProfile skips undefined keys, audits update, and handles missing profile', async () => {
    const { repo, auditLogs, updateCalls } = createFakeAuthRepo(makeProfileRow());
    const updated = await updateProfile(
      '22222222-2222-4222-8222-222222222222',
      { full_name: 'Andi Wijaya', business_name: undefined },
      repo,
    );

    expect(updated.full_name).toBe('Andi Wijaya');
    expect(updated.business_name).toBe('Kopi Nusantara');
    expect(updateCalls).toEqual([{ full_name: 'Andi Wijaya' }]);
    expect(Object.keys(updateCalls[0] ?? {})).toEqual(['full_name']);
    expect(auditLogs).toEqual([
      {
        user_id: '22222222-2222-4222-8222-222222222222',
        entity_type: 'profile',
        entity_id: '22222222-2222-4222-8222-222222222222',
        event: 'profile.updated',
        metadata: { fields: ['full_name'] },
      },
    ]);

    const missing = createFakeAuthRepo(null);
    await expect(
      updateProfile(
        '22222222-2222-4222-8222-222222222222',
        { business_name: 'Baru' },
        missing.repo,
      ),
    ).rejects.toThrow('Profile not found');
    expect(missing.auditLogs.length).toBe(0);

    await expect(
      updateProfile('22222222-2222-4222-8222-222222222222', {}, repo),
    ).rejects.toThrow(/At least one/);
  });

  test('updateProfile saves notification preferences and audits the changed fields', async () => {
    const { repo, auditLogs, updateCalls } = createFakeAuthRepo(makeProfileRow());
    const updated = await updateProfile(
      '22222222-2222-4222-8222-222222222222',
      { notify_in_app: true, notify_email: false },
      repo,
    );

    expect(updated.notify_email).toBe(false);
    expect(updated.notify_in_app).toBe(true);
    expect(updated.full_name).toBe('Budi Santoso');
    expect(updateCalls).toEqual([{ notify_in_app: true, notify_email: false }]);
    expect(auditLogs[0]?.metadata).toEqual({ fields: ['notify_in_app', 'notify_email'] });
  });

  test('recordLogout records auth.logout audit log and invokes signOutUser', async () => {
    const { repo, auditLogs, signedOutTokens } = createFakeAuthRepo(makeProfileRow());
    await recordLogout('22222222-2222-4222-8222-222222222222', 'jwt-token-abc', repo);

    expect(auditLogs).toEqual([
      {
        user_id: '22222222-2222-4222-8222-222222222222',
        entity_type: 'profile',
        entity_id: '22222222-2222-4222-8222-222222222222',
        event: 'auth.logout',
        metadata: {},
      },
    ]);
    expect(signedOutTokens).toEqual(['jwt-token-abc']);
  });

  test('routes reject missing or malformed Bearer token with 401 envelope', async () => {
    const endpoints: ReadonlyArray<{ readonly path: string; readonly method: string }> = [
      { path: '/api/auth/session', method: 'GET' },
      { path: '/api/auth/me', method: 'GET' },
      { path: '/api/auth/me', method: 'PATCH' },
      { path: '/api/auth/logout', method: 'POST' },
    ];

    const invalidHeaders: ReadonlyArray<string | undefined> = [
      undefined,
      'Basic abc123',
      'Bearer',
      'Bearer    ',
      'Bearer token extra',
    ];

    for (const endpoint of endpoints) {
      for (const header of invalidHeaders) {
        const init: RequestInit =
          header === undefined
            ? { method: endpoint.method }
            : { method: endpoint.method, headers: { Authorization: header } };

        const response = await app.request(endpoint.path, init);
        expect(response.status).toBe(401);

        const body: unknown = await response.json();
        expect(typeof body).toBe('object');
        expect(body).not.toBeNull();
        expect(body).toMatchObject({ success: false });
        if (typeof body === 'object' && body !== null && 'message' in body) {
          expect(typeof body.message).toBe('string');
          expect(String(body.message).length).toBeGreaterThan(0);
        } else {
          throw new Error('Expected error response body to include message');
        }
      }
    }
  });
});
