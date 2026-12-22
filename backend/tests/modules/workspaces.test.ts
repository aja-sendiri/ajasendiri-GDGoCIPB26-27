import { describe, expect, test } from 'bun:test';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { app } from '../../src/app.js';
import { AppException } from '../../src/exceptions/app-exception.js';
import type { AuthVariables } from '../../src/middleware/auth.js';
import { errorHandler } from '../../src/middleware/error-handler.js';
import {
  WORKSPACE_HEADER_NAME,
  createRequireWorkspace,
  type WorkspaceVariables,
} from '../../src/middleware/workspace.js';
import {
  DEFAULT_WORKSPACE_ICON,
  type WorkspaceRowDto,
  type WorkspacesRepository,
} from '../../src/modules/workspaces/workspaces.dto.js';
import {
  createWorkspaceSchema,
  deriveWorkspaceSlug,
  updateWorkspaceSchema,
} from '../../src/modules/workspaces/workspaces.request.js';
import { toWorkspaceResource } from '../../src/modules/workspaces/workspaces.resource.js';
import { parseStoragePaths } from '../../src/modules/workspaces/workspaces.row-mappers.js';
import { createWorkspacesRouter } from '../../src/modules/workspaces/workspaces.route.js';
import {
  assertWorkspaceAccess,
  createWorkspace,
  deleteWorkspace,
  listWorkspaces,
  updateWorkspace,
} from '../../src/modules/workspaces/workspaces.service.js';

const OWNER_A = '11111111-1111-4111-8111-111111111111';
const OWNER_B = '22222222-2222-4222-8222-222222222222';

function createFakeWorkspacesRepo(
  seed: readonly WorkspaceRowDto[] = [],
  storagePathsByWorkspace: ReadonlyMap<string, readonly string[]> = new Map(),
) {
  const rows: WorkspaceRowDto[] = seed.map((row) => ({ ...row }));
  const removedStorageCalls: Array<readonly string[]> = [];
  let storageShouldThrow = false;
  let counter = 1;

  const nextId = (): string => {
    const suffix = String(counter).padStart(12, '0');
    counter += 1;
    return `33333333-3333-4333-8333-${suffix}`;
  };

  const repo: WorkspacesRepository = {
    async listByOwner(ownerId) {
      return rows
        .filter((row) => row.owner_id === ownerId)
        .sort((a, b) => {
          if (a.is_default !== b.is_default) {
            return a.is_default ? -1 : 1;
          }
          return a.created_at.localeCompare(b.created_at);
        });
    },

    async findByIdForOwner(workspaceId, ownerId) {
      return (
        rows.find((row) => row.id === workspaceId && row.owner_id === ownerId) ?? null
      );
    },

    async ensureDefaultForOwner(ownerId, defaultName) {
      const existingDefault = rows.find(
        (row) => row.owner_id === ownerId && row.is_default,
      );
      if (existingDefault !== undefined) {
        return existingDefault;
      }

      const existingAny = rows.find((row) => row.owner_id === ownerId);
      if (existingAny !== undefined) {
        const idx = rows.indexOf(existingAny);
        const promoted: WorkspaceRowDto = {
          ...existingAny,
          is_default: true,
          updated_at: '2026-12-22T12:00:00.000Z',
        };
        rows[idx] = promoted;
        return promoted;
      }

      const created: WorkspaceRowDto = {
        id: nextId(),
        owner_id: ownerId,
        name: defaultName,
        slug: deriveWorkspaceSlug(defaultName),
        icon: DEFAULT_WORKSPACE_ICON,
        is_default: true,
        created_at: `2026-12-22T10:00:0${counter}.000Z`,
        updated_at: `2026-12-22T10:00:0${counter}.000Z`,
      };
      rows.push(created);
      return created;
    },

    async create(ownerId, input) {
      const created: WorkspaceRowDto = {
        id: nextId(),
        owner_id: ownerId,
        name: input.name,
        slug: input.slug,
        icon: input.icon,
        is_default: false,
        created_at: `2026-12-22T11:00:0${counter}.000Z`,
        updated_at: `2026-12-22T11:00:0${counter}.000Z`,
      };
      rows.push(created);
      return created;
    },

    async updateAtomic(workspaceId, ownerId, input) {
      const idx = rows.findIndex(
        (row) => row.id === workspaceId && row.owner_id === ownerId,
      );
      if (idx === -1) {
        return null;
      }

      if (input.is_default === true) {
        for (let i = 0; i < rows.length; i += 1) {
          const item = rows[i];
          if (item !== undefined && item.owner_id === ownerId && item.id !== workspaceId) {
            rows[i] = { ...item, is_default: false };
          }
        }
      }

      const current = rows[idx];
      if (current === undefined) {
        return null;
      }
      const updated: WorkspaceRowDto = {
        ...current,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.is_default !== undefined ? { is_default: input.is_default } : {}),
        updated_at: '2026-12-22T13:00:00.000Z',
      };
      rows[idx] = updated;
      return updated;
    },

    async deleteAtomic(workspaceId, ownerId) {
      const owned = rows.filter((row) => row.owner_id === ownerId);
      const target = owned.find((row) => row.id === workspaceId);
      if (target === undefined) {
        return { outcome: 'not_found', storagePaths: [] };
      }
      if (owned.length <= 1) {
        return { outcome: 'last_workspace', storagePaths: [] };
      }
      if (target.is_default) {
        return { outcome: 'is_default', storagePaths: [] };
      }
      const idx = rows.findIndex((row) => row.id === workspaceId);
      if (idx !== -1) {
        rows.splice(idx, 1);
      }
      return {
        outcome: 'deleted',
        storagePaths: storagePathsByWorkspace.get(workspaceId) ?? [],
      };
    },

    async removeContextFilesFromStorage(paths) {
      removedStorageCalls.push(paths);
      if (storageShouldThrow) {
        throw new Error('storage unavailable');
      }
    },
  };

  return {
    repo,
    rows,
    removedStorageCalls,
    failStorageRemove: () => {
      storageShouldThrow = true;
    },
  };
}

function makeFakeAuth(userId: string): MiddlewareHandler<{ Variables: AuthVariables }> {
  return async (c, next) => {
    c.set('user', { id: userId, email: 'owner@artha.local', role: 'authenticated' });
    c.set('accessToken', 'fake-token');
    await next();
  };
}

describe('workspaces module', () => {
  test('request schemas and deriveWorkspaceSlug normalize and reject invalid input', () => {
    expect(deriveWorkspaceSlug('  Kopi Senja - Malang!  ')).toBe('kopi-senja-malang');
    expect(deriveWorkspaceSlug('!!!')).toBe('workspace');

    const created = createWorkspaceSchema.safeParse({ name: '  Cabang Surabaya  ' });
    expect(created.success).toBe(true);
    if (created.success) {
      expect(created.data.name).toBe('Cabang Surabaya');
    }

    expect(createWorkspaceSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(createWorkspaceSchema.safeParse({ name: 'a'.repeat(81) }).success).toBe(false);
    expect(createWorkspaceSchema.safeParse({ name: 'Valid', slug: 'Bad Slug!' }).success).toBe(
      false,
    );
    expect(updateWorkspaceSchema.safeParse({}).success).toBe(false);
    expect(updateWorkspaceSchema.safeParse({ is_default: true }).success).toBe(true);
    expect(updateWorkspaceSchema.safeParse({ icon: 'coffee' }).success).toBe(true);
    expect(createWorkspaceSchema.safeParse({ name: 'Valid', icon: 'invalid-icon' }).success).toBe(
      false,
    );
    expect(updateWorkspaceSchema.safeParse({ icon: 'invalid-icon' }).success).toBe(false);
  });

  test('toWorkspaceResource strips owner_id from response', () => {
    const row: WorkspaceRowDto = {
      id: '33333333-3333-4333-8333-000000000001',
      owner_id: OWNER_A,
      name: 'Kopi Senja',
      slug: 'kopi-senja',
      icon: 'coffee',
      is_default: true,
      created_at: '2026-12-22T10:00:00.000Z',
      updated_at: '2026-12-22T10:00:00.000Z',
    };
    const resource = toWorkspaceResource(row);
    expect(resource).toEqual({
      id: row.id,
      name: row.name,
      slug: row.slug,
      icon: 'coffee',
      is_default: true,
      created_at: row.created_at,
      updated_at: row.updated_at,
    });
    expect('owner_id' in resource).toBe(false);
  });

  test('listWorkspaces provisions default workspace once even under concurrent calls', async () => {
    const { repo, rows } = createFakeWorkspacesRepo();
    const [first, second] = await Promise.all([
      listWorkspaces(OWNER_A, repo),
      listWorkspaces(OWNER_A, repo),
    ]);

    expect(rows.length).toBe(1);
    expect(first.length).toBe(1);
    expect(second.length).toBe(1);
    expect(first[0]?.id).toBe(second[0]?.id);
    expect(first[0]?.is_default).toBe(true);
  });

  test('create, update default, and delete guards preserve invariants', async () => {
    const { repo } = createFakeWorkspacesRepo();
    const branch = await createWorkspace(
      OWNER_A,
      { name: 'Kopi Senja - Jakarta', slug: 'kopi-senja-jakarta', icon: 'coffee' },
      repo,
    );
    const listed = await listWorkspaces(OWNER_A, repo);
    expect(listed.length).toBe(2);
    const defaultWs = listed.find((row) => row.is_default);
    if (defaultWs === undefined) {
      throw new Error('Expected default workspace to exist');
    }

    await expect(deleteWorkspace(OWNER_A, defaultWs.id, repo)).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(
      updateWorkspace(OWNER_A, defaultWs.id, { is_default: false }, repo),
    ).rejects.toMatchObject({ statusCode: 409 });

    const promoted = await updateWorkspace(OWNER_A, branch.id, { is_default: true }, repo);
    expect(promoted.is_default).toBe(true);

    const afterPromote = await listWorkspaces(OWNER_A, repo);
    expect(afterPromote.filter((row) => row.is_default).map((row) => row.id)).toEqual([
      branch.id,
    ]);

    await deleteWorkspace(OWNER_A, defaultWs.id, repo);
    await expect(deleteWorkspace(OWNER_A, branch.id, repo)).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  test('assertWorkspaceAccess and mutations block cross-owner IDOR with 404', async () => {
    const { repo } = createFakeWorkspacesRepo();
    const [wsA] = await listWorkspaces(OWNER_A, repo);
    if (wsA === undefined) {
      throw new Error('Expected workspace A');
    }

    const allowed = await assertWorkspaceAccess(OWNER_A, wsA.id, repo);
    expect(allowed.id).toBe(wsA.id);

    let accessError: unknown;
    try {
      await assertWorkspaceAccess(OWNER_B, wsA.id, repo);
    } catch (error: unknown) {
      accessError = error;
    }
    expect(accessError).toBeInstanceOf(AppException);
    if (accessError instanceof AppException) {
      expect(accessError.statusCode).toBe(404);
    }

    await expect(
      updateWorkspace(OWNER_B, wsA.id, { name: 'Hijacked' }, repo),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(deleteWorkspace(OWNER_B, wsA.id, repo)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  test('requireWorkspace validates X-Workspace-Id strictly without silent fallback', async () => {
    const { repo } = createFakeWorkspacesRepo();
    const [wsA] = await listWorkspaces(OWNER_A, repo);
    if (wsA === undefined) {
      throw new Error('Expected workspace A');
    }

    const testApp = new Hono<{ Variables: WorkspaceVariables }>();
    testApp.onError(errorHandler);
    testApp.get('/scoped', makeFakeAuth(OWNER_A), createRequireWorkspace({ repo }), (c) =>
      c.json({ success: true, workspaceId: c.get('workspaceId') }),
    );
    testApp.get('/scoped-b', makeFakeAuth(OWNER_B), createRequireWorkspace({ repo }), (c) =>
      c.json({ success: true, workspaceId: c.get('workspaceId') }),
    );

    const missing = await testApp.request('/scoped');
    expect(missing.status).toBe(400);

    const empty = await testApp.request('/scoped', {
      headers: { [WORKSPACE_HEADER_NAME]: '   ' },
    });
    expect(empty.status).toBe(400);

    const invalidUuid = await testApp.request('/scoped', {
      headers: { [WORKSPACE_HEADER_NAME]: 'not-a-uuid' },
    });
    expect(invalidUuid.status).toBe(400);

    const foreign = await testApp.request('/scoped-b', {
      headers: { [WORKSPACE_HEADER_NAME]: wsA.id },
    });
    expect(foreign.status).toBe(404);

    const ok = await testApp.request('/scoped', {
      headers: { [WORKSPACE_HEADER_NAME]: wsA.id },
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ success: true, workspaceId: wsA.id });
  });

  test('HTTP routes require Bearer auth and support full CRUD lifecycle', async () => {
    const unauthEndpoints: ReadonlyArray<{ readonly method: string; readonly path: string }> = [
      { method: 'GET', path: '/api/workspaces' },
      { method: 'POST', path: '/api/workspaces' },
      { method: 'PATCH', path: '/api/workspaces/33333333-3333-4333-8333-000000000001' },
      { method: 'DELETE', path: '/api/workspaces/33333333-3333-4333-8333-000000000001' },
    ];
    for (const ep of unauthEndpoints) {
      const res = await app.request(ep.path, { method: ep.method });
      expect(res.status).toBe(401);
    }

    const { repo } = createFakeWorkspacesRepo();
    const router = createWorkspacesRouter({
      repo,
      authMiddleware: makeFakeAuth(OWNER_A),
      strictAuthMiddleware: makeFakeAuth(OWNER_A),
    });
    const testApp = new Hono();
    testApp.onError(errorHandler);
    testApp.route('/api/workspaces', router);

    const listRes = await testApp.request('/api/workspaces');
    expect(listRes.status).toBe(200);

    const createRes = await testApp.request('/api/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Kopi Senja - Bandung' }),
    });
    expect(createRes.status).toBe(201);
    const createdBodySchema = z.object({
      success: z.literal(true),
      data: z.object({
        id: z.string(),
        slug: z.string(),
        icon: z.string(),
        is_default: z.boolean(),
      }),
    });
    const createdBody = createdBodySchema.parse(await createRes.json());
    expect(createdBody.data.slug).toBe('kopi-senja-bandung');
    expect(createdBody.data.icon).toBe('store');
    expect(createdBody.data.is_default).toBe(false);

    const createIconRes = await testApp.request('/api/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Gudang Utara', icon: 'warehouse' }),
    });
    expect(createIconRes.status).toBe(201);
    const createdIconBody = createdBodySchema.parse(await createIconRes.json());
    expect(createdIconBody.data.icon).toBe('warehouse');

    const invalidIconRes = await testApp.request('/api/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Invalid', icon: 'rocket' }),
    });
    expect(invalidIconRes.status).toBe(400);

    const patchRes = await testApp.request(`/api/workspaces/${createdBody.data.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Kopi Senja Bandung Pusat', icon: 'coffee' }),
    });
    expect(patchRes.status).toBe(200);
    const patchedBody = createdBodySchema.parse(await patchRes.json());
    expect(patchedBody.data.icon).toBe('coffee');

    const patchIconOnlyRes = await testApp.request(`/api/workspaces/${createdBody.data.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ icon: 'utensils' }),
    });
    expect(patchIconOnlyRes.status).toBe(200);
    const patchedIconOnly = createdBodySchema.parse(await patchIconOnlyRes.json());
    expect(patchedIconOnly.data.icon).toBe('utensils');

    const defaultRes = await testApp.request(
      `/api/workspaces/${createdBody.data.id}/default`,
      { method: 'PATCH' },
    );
    expect(defaultRes.status).toBe(200);

    const deleteDefaultRes = await testApp.request(`/api/workspaces/${createdBody.data.id}`, {
      method: 'DELETE',
    });
    expect(deleteDefaultRes.status).toBe(409);
  });

  test('deleteWorkspace cleans safe owned and legacy default storage paths best-effort', async () => {
    const wsDefault: WorkspaceRowDto = {
      id: '33333333-3333-4333-8333-000000000001',
      owner_id: OWNER_A,
      name: 'Utama',
      slug: 'utama',
      icon: 'store',
      is_default: true,
      created_at: '2026-12-22T10:00:00.000Z',
      updated_at: '2026-12-22T10:00:00.000Z',
    };
    const wsBranch: WorkspaceRowDto = {
      id: '33333333-3333-4333-8333-000000000002',
      owner_id: OWNER_A,
      name: 'Cabang',
      slug: 'cabang',
      icon: 'coffee',
      is_default: false,
      created_at: '2026-12-22T10:01:00.000Z',
      updated_at: '2026-12-22T10:01:00.000Z',
    };
    const storageMap = new Map<string, readonly string[]>([
      [
        wsBranch.id,
        [
          `${OWNER_A}/${wsBranch.id}/nota.pdf`,
          `${OWNER_A}/${wsBranch.id}/nota.pdf`,
          `${OWNER_A}/default/legacy.pdf`,
          `${OWNER_A}/${wsDefault.id}/other.pdf`,
          `${OWNER_B}/${wsBranch.id}/foreign.pdf`,
          `${OWNER_A}/${wsBranch.id}/../escape.pdf`,
        ],
      ],
    ]);

    const { repo, removedStorageCalls, failStorageRemove } = createFakeWorkspacesRepo(
      [wsDefault, wsBranch],
      storageMap,
    );

    await expect(deleteWorkspace(OWNER_A, wsDefault.id, repo)).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(deleteWorkspace(OWNER_B, wsBranch.id, repo)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(removedStorageCalls.length).toBe(0);

    failStorageRemove();
    await deleteWorkspace(OWNER_A, wsBranch.id, repo);
    expect(removedStorageCalls).toEqual([
      [`${OWNER_A}/${wsBranch.id}/nota.pdf`, `${OWNER_A}/default/legacy.pdf`],
    ]);
  });

  test('parseStoragePaths logs structured error and returns empty array on malformed rows', () => {
    const logged: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
      logged.push(args.map((arg) => String(arg)).join(' '));
    };
    try {
      const valid = parseStoragePaths(
        [{ storage_path: `${OWNER_A}/ws/file.pdf` }],
        '33333333-3333-4333-8333-000000000002',
      );
      expect(valid).toEqual([`${OWNER_A}/ws/file.pdf`]);
      expect(logged.length).toBe(0);

      const invalid = parseStoragePaths(
        [{ storage_path: 123 }],
        '33333333-3333-4333-8333-000000000002',
      );
      expect(invalid).toEqual([]);
      expect(logged.length).toBe(1);
      expect(logged[0]).toContain('workspace_storage_paths_parse_failed');
      expect(logged[0]).toContain('33333333-3333-4333-8333-000000000002');
    } finally {
      console.error = originalError;
    }
  });
});
