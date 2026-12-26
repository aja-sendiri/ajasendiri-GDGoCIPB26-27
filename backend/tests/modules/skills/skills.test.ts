import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';
import { AppException } from '../../../src/exceptions/app-exception.js';
import type {
  CreateSkillDto,
  SkillRecord,
  SkillsRepository,
  UpdateSkillDto,
} from '../../../src/modules/skills/skills.dto.js';
import {
  parseCreateSkillRequest,
  parseListSkillsQuery,
  parseUpdateSkillRequest,
} from '../../../src/modules/skills/skills.request.js';
import { throwSanitizedSkillsDbError } from '../../../src/modules/skills/skills.repository.js';
import { toSkillResource } from '../../../src/modules/skills/skills.resource.js';
import {
  createSkill,
  deleteSkill,
  getSkillById,
  listSkills,
  updateSkill,
} from '../../../src/modules/skills/skills.service.js';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const WS_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WS_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const BUILTIN_STOK_ID = '90000000-0000-4000-8000-000000000001';

function createInMemorySkillsRepo(seed: SkillRecord[] = []): SkillsRepository {
  const rows = [...seed];
  let seq = 1;

  return {
    async listAccessible(userId, workspaceId) {
      return rows.filter(
        (row) =>
          row.is_builtin ||
          (row.user_id === userId && row.workspace_id === workspaceId),
      );
    },
    async findByIdForAccess(id, userId, workspaceId) {
      return (
        rows.find(
          (row) =>
            row.id === id &&
            (row.is_builtin ||
              (row.user_id === userId && row.workspace_id === workspaceId)),
        ) ?? null
      );
    },
    async findBuiltinBySlug(slug) {
      return rows.find((row) => row.is_builtin && row.slug === slug) ?? null;
    },
    async findCustomBySlug(userId, workspaceId, slug) {
      return (
        rows.find(
          (row) =>
            !row.is_builtin &&
            row.user_id === userId &&
            row.workspace_id === workspaceId &&
            row.slug === slug,
        ) ?? null
      );
    },
    async findCustomByOverrideSlug(userId, workspaceId, builtinSlug) {
      return (
        rows.find(
          (row) =>
            !row.is_builtin &&
            row.user_id === userId &&
            row.workspace_id === workspaceId &&
            row.overrides_builtin_slug === builtinSlug,
        ) ?? null
      );
    },
    async createCustom(userId, workspaceId, input: CreateSkillDto) {
      const now = `2026-12-25T00:00:0${seq}.000Z`;
      seq += 1;
      const record: SkillRecord = {
        id: `00000000-0000-4000-8000-00000000000${seq}`,
        user_id: userId,
        workspace_id: workspaceId,
        slug: input.slug,
        name: input.name,
        description: input.description,
        icon: input.icon,
        instructions: input.instructions,
        is_builtin: false,
        is_enabled: input.is_enabled,
        overrides_builtin_slug: null,
        created_at: now,
        updated_at: now,
      };
      rows.push(record);
      return record;
    },
    async createCustomOverride(userId, workspaceId, builtinSlug, input: CreateSkillDto) {
      const now = `2026-12-25T00:00:0${seq}.000Z`;
      seq += 1;
      const record: SkillRecord = {
        id: `00000000-0000-4000-8000-00000000000${seq}`,
        user_id: userId,
        workspace_id: workspaceId,
        slug: input.slug,
        name: input.name,
        description: input.description,
        icon: input.icon,
        instructions: input.instructions,
        is_builtin: false,
        is_enabled: input.is_enabled,
        overrides_builtin_slug: builtinSlug,
        created_at: now,
        updated_at: now,
      };
      rows.push(record);
      return record;
    },
    async updateCustom(id, userId, workspaceId, input: UpdateSkillDto) {
      const index = rows.findIndex(
        (row) =>
          row.id === id &&
          !row.is_builtin &&
          row.user_id === userId &&
          row.workspace_id === workspaceId,
      );
      if (index === -1) {
        return null;
      }
      const current = rows[index]!;
      const next: SkillRecord = {
        ...current,
        slug: input.slug ?? current.slug,
        name: input.name ?? current.name,
        description: input.description ?? current.description,
        icon: input.icon ?? current.icon,
        instructions: input.instructions ?? current.instructions,
        is_enabled: input.is_enabled ?? current.is_enabled,
        updated_at: '2026-12-25T01:00:00.000Z',
      };
      rows[index] = next;
      return next;
    },
    async deleteCustom(id, userId, workspaceId) {
      const index = rows.findIndex(
        (row) =>
          row.id === id &&
          !row.is_builtin &&
          row.user_id === userId &&
          row.workspace_id === workspaceId,
      );
      if (index === -1) {
        return false;
      }
      rows.splice(index, 1);
      return true;
    },
  };
}

const BUILTIN_STOK: SkillRecord = {
  id: BUILTIN_STOK_ID,
  workspace_id: null,
  user_id: null,
  slug: 'stok',
  name: 'Cek Stok',
  description: 'Cek stok menipis.',
  icon: 'package',
  instructions: 'Gunakan read_products untuk cek stok.',
  is_builtin: true,
  is_enabled: true,
  overrides_builtin_slug: null,
  created_at: '2026-12-25T00:00:00.000Z',
  updated_at: '2026-12-25T00:00:00.000Z',
};

describe('skills service', () => {
  test('supports custom skill CRUD and strips internal fields in resource', async () => {
    const repo = createInMemorySkillsRepo([BUILTIN_STOK]);

    const created = await createSkill(
      USER_A,
      WS_1,
      {
        slug: 'promo-ramadan',
        name: 'Promo Ramadan',
        description: 'Susun draf promo musiman',
        icon: 'tag',
        instructions: 'Buat draf promo tanpa ubah stok langsung.',
        is_enabled: true,
      },
      repo,
    );

    const resource = toSkillResource(created);
    expect('user_id' in resource).toBe(false);
    expect('workspace_id' in resource).toBe(false);
    expect('overrides_builtin_slug' in resource).toBe(false);
    expect(resource.slug).toBe('promo-ramadan');
    expect(resource.is_builtin).toBe(false);

    const listed = await listSkills(USER_A, WS_1, {}, repo);
    expect(listed.map((row) => row.slug)).toEqual(['stok', 'promo-ramadan']);

    const filtered = await listSkills(USER_A, WS_1, { q: 'ramadan' }, repo);
    expect(filtered.map((row) => row.slug)).toEqual(['promo-ramadan']);

    const updated = await updateSkill(
      created.id,
      USER_A,
      WS_1,
      { name: 'Promo Spesial', is_enabled: false },
      repo,
    );
    expect(updated.name).toBe('Promo Spesial');
    expect(updated.is_enabled).toBe(false);

    const enabledOnly = await listSkills(USER_A, WS_1, { enabled: true }, repo);
    expect(enabledOnly.map((row) => row.slug)).toEqual(['stok']);

    await deleteSkill(created.id, USER_A, WS_1, repo);
    await expect(getSkillById(created.id, USER_A, WS_1, repo)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  test('rejects duplicate slugs with built-in or same workspace, allows across workspaces', async () => {
    const repo = createInMemorySkillsRepo([BUILTIN_STOK]);

    await expect(
      createSkill(
        USER_A,
        WS_1,
        {
          slug: 'stok',
          name: 'Stok Custom',
          description: '',
          icon: 'package',
          instructions: 'Instruksi.',
          is_enabled: true,
        },
        repo,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    await createSkill(
      USER_A,
      WS_1,
      {
        slug: 'audit-mingguan',
        name: 'Audit Mingguan',
        description: '',
        icon: 'clipboard-list',
        instructions: 'Cek ringkasan mingguan.',
        is_enabled: true,
      },
      repo,
    );

    await expect(
      createSkill(
        USER_A,
        WS_1,
        {
          slug: 'audit-mingguan',
          name: 'Audit Duplikat',
          description: '',
          icon: 'clipboard-list',
          instructions: 'Instruksi lain.',
          is_enabled: true,
        },
        repo,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    const otherWsSkill = await createSkill(
      USER_A,
      WS_2,
      {
        slug: 'audit-mingguan',
        name: 'Audit WS 2',
        description: '',
        icon: 'clipboard-list',
        instructions: 'Instruksi ws 2.',
        is_enabled: true,
      },
      repo,
    );
    expect(otherWsSkill.workspace_id).toBe(WS_2);
  });

  test('enforces cross-workspace isolation and built-in read-only protection', async () => {
    const repo = createInMemorySkillsRepo([BUILTIN_STOK]);
    const custom = await createSkill(
      USER_A,
      WS_1,
      {
        slug: 'khusus-ws1',
        name: 'Khusus WS1',
        description: '',
        icon: 'sparkles',
        instructions: 'Instruksi khusus.',
        is_enabled: true,
      },
      repo,
    );

    await expect(getSkillById(custom.id, USER_A, WS_2, repo)).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(getSkillById(custom.id, USER_B, WS_1, repo)).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(
      updateSkill(custom.id, USER_A, WS_2, { name: 'Ubah' }, repo),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(deleteSkill(custom.id, USER_A, WS_2, repo)).rejects.toMatchObject({
      statusCode: 404,
    });

    const overridden = await updateSkill(
      BUILTIN_STOK_ID,
      USER_A,
      WS_1,
      { name: 'Stok Toko A', slug: 'stok-toko-a', description: 'Khusus toko A' },
      repo,
    );
    expect(overridden.is_builtin).toBe(false);
    expect(overridden.workspace_id).toBe(WS_1);
    expect(overridden.overrides_builtin_slug).toBe('stok');
    expect(overridden.slug).toBe('stok-toko-a');

    const ws1List = await listSkills(USER_A, WS_1, {}, repo);
    expect(ws1List.map((row) => row.slug)).toEqual(['stok-toko-a', 'khusus-ws1']);

    const ws2List = await listSkills(USER_A, WS_2, {}, repo);
    expect(ws2List.map((row) => row.slug)).toEqual(['stok']);

    const renamedBack = await updateSkill(
      overridden.id,
      USER_A,
      WS_1,
      { slug: 'stok' },
      repo,
    );
    expect(renamedBack.slug).toBe('stok');

    await expect(
      updateSkill(overridden.id, USER_A, WS_1, { slug: 'khusus-ws1' }, repo),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: 'Skill sudah ada.',
    });

    await expect(
      deleteSkill(BUILTIN_STOK_ID, USER_A, WS_1, repo),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: 'Skill bawaan tidak dapat dihapus.',
    });
  });
});

describe('skills request validation', () => {
  test('validates icon allowlist, strips control/bidi chars, and enforces strict body', async () => {
    const app = new Hono();
    app.post('/skills', async (c) => c.json(await parseCreateSkillRequest(c)));
    app.patch('/skills', async (c) => c.json(await parseUpdateSkillRequest(c)));
    app.get('/skills', (c) => c.json(parseListSkillsQuery(c)));
    app.onError((err, c) =>
      c.json(
        { message: err.message },
        err instanceof AppException ? err.statusCode : 500,
      ),
    );

    const validRes = await app.request('/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: '  Cek-\u202EArus-Kas\u0000 ',
        name: 'Cek \u200EArus Kas',
        description: 'Ringkasan harian',
        icon: 'calculator',
        instructions: 'Baris 1\u0007\nBaris 2',
      }),
    });
    expect(validRes.status).toBe(200);
    const validBody = (await validRes.json()) as Record<string, unknown>;
    expect(validBody.slug).toBe('cek-arus-kas');
    expect(validBody.name).toBe('Cek Arus Kas');
    expect(validBody.instructions).toBe('Baris 1\nBaris 2');

    const badIconRes = await app.request('/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: 'ikon-aneh',
        name: 'Ikon Aneh',
        icon: '<svg></svg>',
        instructions: 'Instruksi valid.',
      }),
    });
    expect(badIconRes.status).toBe(400);

    const emptyPatchRes = await app.request('/skills', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(emptyPatchRes.status).toBe(400);

    const badQueryRes = await app.request('/skills?enabled=maybe');
    expect(badQueryRes.status).toBe(400);

    const injectedOverrideRes = await app.request('/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: 'inject-override',
        name: 'Inject Override',
        instructions: 'Instruksi valid.',
        overrides_builtin_slug: 'stok',
      }),
    });
    expect(injectedOverrideRes.status).toBe(400);

    const injectedPatchRes = await app.request('/skills', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Ubah Nama',
        is_builtin: true,
      }),
    });
    expect(injectedPatchRes.status).toBe(400);
  });

  test('returns Indonesian 500 messages and logs structured errors without raw details', async () => {
    const logged: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
      logged.push(args.map((arg) => String(arg)).join(' '));
    };

    try {
      expect(() =>
        throwSanitizedSkillsDbError(
          'listAccessible',
          { code: '42P01', message: 'secret table details' },
          'Gagal memuat daftar skill.',
        ),
      ).toThrow('Gagal memuat daftar skill.');

      const repo = createInMemorySkillsRepo([BUILTIN_STOK]);
      repo.createCustom = async () => {
        throw { code: 'XX000', message: 'raw pg failure' };
      };
      await expect(
        createSkill(
          USER_A,
          WS_1,
          {
            slug: 'baru',
            name: 'Baru',
            description: '',
            icon: 'sparkles',
            instructions: 'Instruksi.',
            is_enabled: true,
          },
          repo,
        ),
      ).rejects.toMatchObject({
        statusCode: 500,
        message: 'Gagal menyimpan skill.',
      });
    } finally {
      console.error = originalError;
    }

    expect(logged.join(' ')).not.toContain('secret table details');
    expect(logged.join(' ')).not.toContain('raw pg failure');
    expect(logged.join(' ')).toContain('skills_repository');
    expect(logged.join(' ')).toContain('skills_service');
  });
});
