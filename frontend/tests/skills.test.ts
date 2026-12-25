import { describe, expect, test } from 'bun:test';
import type { ComposerValue } from '@mirayavandiepen/bricka';
import {
  createSkill,
  deleteSkill,
  listSkills,
  updateSkill,
} from '@/features/skills/api/skills-api';
import {
  buildDuplicateSkillSlug,
  isSkillResource,
  isSkillsListResource,
  slugifySkillName,
  type SkillResource,
} from '@/features/skills/types/schema';
import {
  extractMentionedContextFiles,
  extractSkillIdsFromValue,
} from '@/features/chat/utils/chat-composer-triggers';
import { enqueueMessage } from '@/features/chat/api/enqueueMessage';

const SKILL_1 = '10000000-0000-4000-8000-000000000001';
const SKILL_2 = '10000000-0000-4000-8000-000000000002';
const SKILL_3 = '10000000-0000-4000-8000-000000000003';
const SKILL_4 = '10000000-0000-4000-8000-000000000004';
const FILE_1 = '55555555-5555-4555-8555-555555555555';

const SAMPLE_SKILL: SkillResource = {
  id: SKILL_1,
  slug: 'rekap-margin',
  name: 'Rekap Margin',
  description: 'Hitung margin mingguan',
  icon: 'calculator',
  instructions: 'Gunakan data produk dan transaksi.',
  is_builtin: false,
  is_enabled: true,
  created_at: '2026-12-25T00:00:00.000Z',
  updated_at: '2026-12-25T00:00:00.000Z',
};

describe('skills schema and slug helpers', () => {
  test('validates skill resources and rejects invalid icon values', () => {
    expect(isSkillResource(SAMPLE_SKILL)).toBe(true);
    expect(isSkillsListResource({ items: [SAMPLE_SKILL] })).toBe(true);
    expect(isSkillResource({ ...SAMPLE_SKILL, icon: 'raw-svg' })).toBe(false);
    expect(isSkillResource({ ...SAMPLE_SKILL, id: 'not-uuid' })).toBe(false);
  });

  test('slugifies names cleanly and builds duplicate slugs within 40 chars', () => {
    expect(slugifySkillName('Rekap Margin & Stok!')).toBe('rekap-margin-stok');
    expect(slugifySkillName('Café Harian')).toBe('cafe-harian');
    expect(slugifySkillName('   ---   ')).toBe('');
    expect(slugifySkillName('a'.repeat(55)).length).toBeLessThanOrEqual(40);

    expect(buildDuplicateSkillSlug('stok')).toBe('stok-salinan');
    const longDup = buildDuplicateSkillSlug('abcdefghijklmnopqrstuvwxyz0123456789abcd');
    expect(longDup.endsWith('-salinan')).toBe(true);
    expect(longDup.length).toBeLessThanOrEqual(40);
  });
});

describe('skills API helpers', () => {
  test('builds scoped requests for list, create, update, and delete', async () => {
    const calls: Array<{ path: string; method?: string; workspaceId?: string | null }> = [];
    const fakeRequest = (async (path, guard, init) => {
      calls.push({
        path,
        method: init?.method,
        workspaceId: init?.workspaceId,
      });
      if (init?.method === 'DELETE') {
        expect(guard(null)).toBe(true);
        return null;
      }
      if (init?.method === 'GET') {
        expect(guard({ items: [SAMPLE_SKILL] })).toBe(true);
        return { items: [SAMPLE_SKILL] };
      }
      expect(guard(SAMPLE_SKILL)).toBe(true);
      return SAMPLE_SKILL;
    }) as typeof import('@/lib/api-client').apiRequest;

    await listSkills({ workspaceId: 'ws-1', q: 'margin', enabled: true }, fakeRequest);
    await createSkill(
      'ws-1',
      {
        slug: 'rekap-margin',
        name: 'Rekap Margin',
        description: 'Hitung margin',
        icon: 'calculator',
        instructions: 'Instruksi.',
        is_enabled: true,
      },
      fakeRequest,
    );
    await updateSkill('ws-1', SKILL_1, { is_enabled: false }, fakeRequest);
    await deleteSkill('ws-1', SKILL_1, fakeRequest);

    expect(calls).toEqual([
      { path: '/api/skills?q=margin&enabled=true', method: 'GET', workspaceId: 'ws-1' },
      { path: '/api/skills', method: 'POST', workspaceId: 'ws-1' },
      { path: `/api/skills/${encodeURIComponent(SKILL_1)}`, method: 'PATCH', workspaceId: 'ws-1' },
      { path: `/api/skills/${encodeURIComponent(SKILL_1)}`, method: 'DELETE', workspaceId: 'ws-1' },
    ]);
  });
});

describe('Bricka slash skill token extraction', () => {
  test('extracts deduplicated skill IDs capped at 3 and ignores @file tokens', () => {
    const value: ComposerValue = [
      {
        type: 'token',
        trigger: '/',
        item: {
          id: SKILL_1,
          label: 'stok',
          data: { id: SKILL_1, slug: 'stok', name: 'Cek Stok', icon: 'package', is_builtin: true },
        },
      },
      {
        type: 'token',
        trigger: '/',
        item: {
          id: SKILL_1,
          label: 'stok',
          data: { id: SKILL_1, slug: 'stok', name: 'Cek Stok', icon: 'package', is_builtin: true },
        },
      },
      {
        type: 'token',
        trigger: '@',
        item: {
          id: FILE_1,
          label: 'stok.xlsx',
          data: {
            id: FILE_1,
            file_name: 'stok.xlsx',
            mime_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            source_type: 'xlsx',
            size_bytes: 1200,
          },
        },
      },
      {
        type: 'token',
        trigger: '/',
        item: {
          id: SKILL_2,
          label: 'pembelian',
          data: { id: SKILL_2, slug: 'pembelian', name: 'PO', icon: 'shopping-cart', is_builtin: true },
        },
      },
      {
        type: 'token',
        trigger: '/',
        item: {
          id: SKILL_3,
          label: 'invoice',
          data: { id: SKILL_3, slug: 'invoice', name: 'Invoice', icon: 'file-text', is_builtin: true },
        },
      },
      {
        type: 'token',
        trigger: '/',
        item: {
          id: SKILL_4,
          label: 'extra',
          data: { id: SKILL_4, slug: 'extra', name: 'Extra', icon: 'sparkles', is_builtin: false },
        },
      },
      {
        type: 'text',
        text: ' cek sekarang',
      },
    ];

    expect(extractSkillIdsFromValue(value)).toEqual([SKILL_1, SKILL_2, SKILL_3]);
    expect(extractMentionedContextFiles(value).map((file) => file.id)).toEqual([FILE_1]);
    expect(typeof enqueueMessage).toBe('function');
  });
});
