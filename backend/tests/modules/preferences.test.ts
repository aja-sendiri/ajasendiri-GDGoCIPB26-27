import { describe, expect, test } from 'bun:test';
import { Hono, type MiddlewareHandler } from 'hono';
import { AppException } from '../../src/exceptions/app-exception.js';
import type { AuthVariables } from '../../src/middleware/auth.js';
import type {
  PreferencesRepository,
  UserPreferenceRecord,
  UserWorkspacePreferenceRecord,
} from '../../src/modules/preferences/preferences.dto.js';
import { throwSanitizedPreferencesDbError } from '../../src/modules/preferences/preferences.repository.js';
import { createPreferencesRouter } from '../../src/modules/preferences/preferences.route.js';
import { apiRoutes } from '../../src/routes/index.js';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const WS_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WS_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CONV_A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CONV_B = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function createInMemoryPreferencesRepo(): PreferencesRepository {
  const userPrefs = new Map<string, UserPreferenceRecord>();
  const wsPrefs = new Map<string, UserWorkspacePreferenceRecord>();
  const workspaces = new Map<string, string>([
    [WS_A, USER_A],
    [WS_B, USER_B],
  ]);
  const conversations = new Map<string, { userId: string; workspaceId: string }>([
    [CONV_A, { userId: USER_A, workspaceId: WS_A }],
    [CONV_B, { userId: USER_B, workspaceId: WS_B }],
  ]);

  return {
    async findUserPreference(userId) {
      return userPrefs.get(userId) ?? null;
    },
    async upsertUserPreference(userId, themePreference) {
      const now = '2026-12-25T04:10:00.000Z';
      const existing = userPrefs.get(userId);
      const record: UserPreferenceRecord = {
        user_id: userId,
        theme_preference: themePreference,
        created_at: existing?.created_at ?? now,
        updated_at: now,
      };
      userPrefs.set(userId, record);
      return record;
    },
    async workspaceExistsForOwner(workspaceId, userId) {
      return workspaces.get(workspaceId) === userId;
    },
    async conversationExistsForUserWorkspace(conversationId, userId, workspaceId) {
      const conv = conversations.get(conversationId);
      return conv !== undefined && conv.userId === userId && conv.workspaceId === workspaceId;
    },
    async findWorkspacePreference(userId, workspaceId) {
      return wsPrefs.get(`${userId}:${workspaceId}`) ?? null;
    },
    async upsertWorkspacePreference(userId, workspaceId, lastConversationId) {
      const key = `${userId}:${workspaceId}`;
      const now = '2026-12-25T04:10:00.000Z';
      const existing = wsPrefs.get(key);
      const record: UserWorkspacePreferenceRecord = {
        user_id: userId,
        workspace_id: workspaceId,
        last_conversation_id: lastConversationId,
        created_at: existing?.created_at ?? now,
        updated_at: now,
      };
      wsPrefs.set(key, record);
      return record;
    },
  };
}

function createTestApp(userId: string, repository: PreferencesRepository) {
  const authMiddleware: MiddlewareHandler<{ Variables: AuthVariables }> = async (
    c,
    next,
  ) => {
    c.set('user', { id: userId, email: 'test@example.com', role: 'authenticated' });
    c.set('accessToken', 'test-token');
    await next();
  };

  const app = new Hono();
  app.onError((err, c) =>
    c.json(
      { success: false, message: err.message, data: null },
      err instanceof AppException ? err.statusCode : 500,
    ),
  );
  app.route('/api/preferences', createPreferencesRouter({ authMiddleware, repository }));
  return app;
}

describe('preferences module', () => {
  test('returns default system theme when not persisted and upserts theme preference', async () => {
    const repo = createInMemoryPreferencesRepo();
    const app = createTestApp(USER_A, repo);

    const initialRes = await app.request('/api/preferences');
    expect(initialRes.status).toBe(200);
    const initialBody = (await initialRes.json()) as {
      data: { theme_preference: string; persisted: boolean };
    };
    expect(initialBody.data).toEqual({ theme_preference: 'system', persisted: false });

    const putRes = await app.request('/api/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme_preference: 'dark' }),
    });
    expect(putRes.status).toBe(200);
    const putBody = (await putRes.json()) as {
      data: { theme_preference: string; persisted: boolean };
    };
    expect(putBody.data).toEqual({ theme_preference: 'dark', persisted: true });

    const refetchRes = await app.request('/api/preferences');
    const refetchBody = (await refetchRes.json()) as {
      data: { theme_preference: string; persisted: boolean };
    };
    expect(refetchBody.data).toEqual({ theme_preference: 'dark', persisted: true });

    const userBApp = createTestApp(USER_B, repo);
    const userBRes = await userBApp.request('/api/preferences');
    const userBBody = (await userBRes.json()) as {
      data: { theme_preference: string; persisted: boolean };
    };
    expect(userBBody.data).toEqual({ theme_preference: 'system', persisted: false });
  });

  test('validates theme preference and workspace payloads strictly', async () => {
    const repo = createInMemoryPreferencesRepo();
    const app = createTestApp(USER_A, repo);

    const badThemeRes = await app.request('/api/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme_preference: 'sepia' }),
    });
    expect(badThemeRes.status).toBe(400);

    const extraFieldRes = await app.request('/api/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme_preference: 'light', user_id: USER_B }),
    });
    expect(extraFieldRes.status).toBe(400);

    const badJsonRes = await app.request('/api/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{not-json',
    });
    expect(badJsonRes.status).toBe(400);

    const missingQueryRes = await app.request('/api/preferences/workspace');
    expect(missingQueryRes.status).toBe(400);

    const badQueryRes = await app.request('/api/preferences/workspace?workspace_id=abc');
    expect(badQueryRes.status).toBe(400);

    const badConvRes = await app.request('/api/preferences/workspace', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace_id: WS_A, last_conversation_id: 'invalid' }),
    });
    expect(badConvRes.status).toBe(400);
  });

  test('enforces workspace ownership and conversation tenant isolation with 404', async () => {
    const repo = createInMemoryPreferencesRepo();
    const app = createTestApp(USER_A, repo);

    const otherWsGet = await app.request(`/api/preferences/workspace?workspace_id=${WS_B}`);
    expect(otherWsGet.status).toBe(404);

    const otherWsPut = await app.request('/api/preferences/workspace', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace_id: WS_B, last_conversation_id: null }),
    });
    expect(otherWsPut.status).toBe(404);

    const otherConvPut = await app.request('/api/preferences/workspace', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace_id: WS_A, last_conversation_id: CONV_B }),
    });
    expect(otherConvPut.status).toBe(404);

    const validPut = await app.request('/api/preferences/workspace', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace_id: WS_A, last_conversation_id: CONV_A }),
    });
    expect(validPut.status).toBe(200);
    const validPutBody = (await validPut.json()) as {
      data: { workspace_id: string; last_conversation_id: string | null };
    };
    expect(validPutBody.data).toEqual({
      workspace_id: WS_A,
      last_conversation_id: CONV_A,
    });

    const getAfterPut = await app.request(`/api/preferences/workspace?workspace_id=${WS_A}`);
    const getAfterBody = (await getAfterPut.json()) as {
      data: { workspace_id: string; last_conversation_id: string | null };
    };
    expect(getAfterBody.data).toEqual({
      workspace_id: WS_A,
      last_conversation_id: CONV_A,
    });

    const clearPut = await app.request('/api/preferences/workspace', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace_id: WS_A, last_conversation_id: null }),
    });
    expect(clearPut.status).toBe(200);
    const clearBody = (await clearPut.json()) as {
      data: { workspace_id: string; last_conversation_id: string | null };
    };
    expect(clearBody.data).toEqual({
      workspace_id: WS_A,
      last_conversation_id: null,
    });
  });

  test('sanitizes DB errors with structured JSON log and Indonesian 500 message', () => {
    const logged: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
      logged.push(args.map((arg) => String(arg)).join(' '));
    };

    try {
      expect(() =>
        throwSanitizedPreferencesDbError(
          'findUserPreference',
          { code: 'PGRST205', message: 'secret schema relation public.user_preferences' },
          'Gagal memuat preferensi pengguna.',
        ),
      ).toThrow('Gagal memuat preferensi pengguna.');
    } finally {
      console.error = originalError;
    }

    expect(logged).toHaveLength(1);
    expect(JSON.parse(logged[0] ?? '{}')).toEqual({
      scope: 'preferences_repository',
      operation: 'findUserPreference',
      code: 'PGRST205',
    });
    expect(logged.join(' ')).not.toContain('secret schema relation');
  });

  test('mounts authenticated /preferences routes on apiRoutes', async () => {
    const app = new Hono();
    app.onError((err, c) =>
      c.json(
        { success: false, message: err.message, data: null },
        err instanceof AppException ? err.statusCode : 500,
      ),
    );
    app.route('/api', apiRoutes);
    const res = await app.request('/api/preferences');
    expect(res.status).toBe(401);
    const wsRes = await app.request('/api/preferences/workspace');
    expect(wsRes.status).toBe(401);
  });
});
