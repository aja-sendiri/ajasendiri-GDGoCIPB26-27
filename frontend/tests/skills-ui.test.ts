import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SkillCard } from '@/features/skills/components/skill-card';
import { SkillDetailBody } from '@/features/skills/components/skill-detail-sheet';
import { resolveSkillIconEntry } from '@/features/skills/components/skill-icon-meta';
import { SkillRowMobile } from '@/features/skills/components/skill-row-mobile';
import {
  SkillsEmptyState,
  SkillsLoadingSkeleton,
} from '@/features/skills/components/skills-list-states';
import { SkillsToolbar } from '@/features/skills/components/skills-toolbar';
import {
  countSkillsByStatus,
  filterSkills,
  isSkillSlugTaken,
  replaceSkillById,
} from '@/features/skills/utils/skill-filters';
import {
  DEFAULT_SKILL_ICON,
  SKILL_ICON_ALLOWLIST,
  type SkillResource,
} from '@/features/skills/types/schema';

function makeSkill(
  overrides: Partial<SkillResource> & { id: string; slug: string; name: string },
): SkillResource {
  return {
    description: 'Ringkasan skill sintetis',
    icon: 'sparkles',
    instructions: 'Instruksi lengkap untuk diuji.',
    is_builtin: false,
    is_enabled: true,
    created_at: '2026-12-25T00:00:00.000Z',
    updated_at: '2026-12-25T00:00:00.000Z',
    ...overrides,
  };
}

const SKILLS: readonly SkillResource[] = [
  makeSkill({
    id: '10000000-0000-4000-8000-000000000001',
    slug: 'stok',
    name: 'Cek Stok',
    description: 'Pantau produk menipis',
    is_builtin: true,
    is_enabled: true,
  }),
  makeSkill({
    id: '10000000-0000-4000-8000-000000000002',
    slug: 'audit-kas',
    name: 'Audit Kas',
    description: 'Cek selisih kas mingguan',
    is_builtin: false,
    is_enabled: false,
  }),
  makeSkill({
    id: '10000000-0000-4000-8000-000000000003',
    slug: 'tagihan',
    name: 'Buat Tagihan',
    description: 'Susun draf invoice',
    is_builtin: true,
    is_enabled: true,
  }),
];

describe('skill filter and duplicate slug helpers', () => {
  test('returns unified alphabetically sorted list without separating built-in and custom', () => {
    const result = filterSkills(SKILLS, { statusFilter: 'all', searchQuery: '' });
    expect(result.map((item) => item.name)).toEqual([
      'Audit Kas',
      'Buat Tagihan',
      'Cek Stok',
    ]);
  });

  test('filters by enabled and disabled status', () => {
    expect(
      filterSkills(SKILLS, { statusFilter: 'enabled', searchQuery: '' }).map(
        (item) => item.slug,
      ),
    ).toEqual(['tagihan', 'stok']);
    expect(
      filterSkills(SKILLS, { statusFilter: 'disabled', searchQuery: '' }).map(
        (item) => item.slug,
      ),
    ).toEqual(['audit-kas']);
  });

  test('filters case-insensitively across name, slug, and description', () => {
    expect(
      filterSkills(SKILLS, { statusFilter: 'all', searchQuery: '  INVOICE ' }).map(
        (item) => item.slug,
      ),
    ).toEqual(['tagihan']);
    expect(
      filterSkills(SKILLS, { statusFilter: 'all', searchQuery: 'audit-kas' }).map(
        (item) => item.slug,
      ),
    ).toEqual(['audit-kas']);
    expect(
      filterSkills(SKILLS, { statusFilter: 'all', searchQuery: 'cek stok' }).map(
        (item) => item.slug,
      ),
    ).toEqual(['stok']);
  });

  test('computes status counts for DataTabs', () => {
    expect(countSkillsByStatus(SKILLS)).toEqual({
      all: 3,
      enabled: 2,
      disabled: 1,
    });
    expect(countSkillsByStatus([])).toEqual({
      all: 0,
      enabled: 0,
      disabled: 0,
    });
  });

  test('breaks name ties by slug and returns empty array on unmatched query', () => {
    const tied = [
      makeSkill({ id: '2', slug: 'zeta-kas', name: 'Kas Harian' }),
      makeSkill({ id: '1', slug: 'alpha-kas', name: 'Kas Harian' }),
    ];
    expect(
      filterSkills(tied, { statusFilter: 'all', searchQuery: '' }).map(
        (item) => item.slug,
      ),
    ).toEqual(['alpha-kas', 'zeta-kas']);
    expect(
      filterSkills(tied, { statusFilter: 'all', searchQuery: 'tidak-ada-sama-sekali' }),
    ).toEqual([]);
  });

  test('detects duplicate slugs case-insensitively while allowing the edited skill own slug', () => {
    expect(isSkillSlugTaken(SKILLS, 'stok')).toBe(true);
    expect(isSkillSlugTaken(SKILLS, '  AUDIT-KAS  ')).toBe(true);
    expect(
      isSkillSlugTaken(SKILLS, 'audit-kas', '10000000-0000-4000-8000-000000000002'),
    ).toBe(false);
    expect(
      isSkillSlugTaken(SKILLS, 'stok', '10000000-0000-4000-8000-000000000002'),
    ).toBe(true);
    expect(isSkillSlugTaken(SKILLS, 'rekap-baru')).toBe(false);
    expect(isSkillSlugTaken(SKILLS, '   ')).toBe(false);
  });

  test('replaces skill by either previous built-in id or new override id', () => {
    const override = makeSkill({
      id: '99999999-0000-4000-8000-000000000099',
      slug: 'stok-toko',
      name: 'Stok Toko',
      is_builtin: false,
    });
    const replaced = replaceSkillById(SKILLS, SKILLS[0]!.id, override);
    expect(replaced[0]?.id).toBe(override.id);
    const updatedAgain = { ...override, name: 'Stok Utama' };
    const replacedTwice = replaceSkillById(replaced, SKILLS[0]!.id, updatedAgain);
    expect(replacedTwice[0]?.name).toBe('Stok Utama');
  });
});

describe('skills default icon standardization and safety', () => {
  test('matches backend and database default icon sparkles', () => {
    expect(DEFAULT_SKILL_ICON).toBe('sparkles');
    expect(SKILL_ICON_ALLOWLIST).toContain(DEFAULT_SKILL_ICON);
  });

  test('falls back to default sparkles icon for unknown or prototype keys', () => {
    const expected = resolveSkillIconEntry(DEFAULT_SKILL_ICON);
    expect(resolveSkillIconEntry('toString')).toBe(expected);
    expect(resolveSkillIconEntry('__proto__')).toBe(expected);
    expect(resolveSkillIconEntry('tidak-dikenal')).toBe(expected);
  });
});

describe('SkillCard minimalist presentation', () => {
  test('omits built-in/custom badges, raw instructions, Detail text, and Gunakan di Chat button', () => {
    const html = renderToStaticMarkup(
      createElement(SkillCard, {
        skill: makeSkill({
          id: '10000000-0000-4000-8000-000000000010',
          slug: 'rekap-kas',
          name: 'Rekap Kas',
          description: 'Ringkasan kas harian toko',
          instructions: 'INSTRUKSI_RAHASIA_CARD',
          is_builtin: false,
          is_enabled: true,
        }),
        isToggling: false,
        onSelect: () => {},
        onToggleEnabled: () => {},
      }),
    );

    expect(html).toContain('Rekap Kas');
    expect(html).toContain('/rekap-kas');
    expect(html).toContain('Ringkasan kas harian toko');
    expect(html).not.toContain('Bawaan');
    expect(html).not.toContain('Kustom');
    expect(html).not.toContain('INSTRUKSI_RAHASIA_CARD');
    expect(html).not.toContain('>Nonaktif<');
    expect(html).not.toContain('Gunakan di Chat');
    expect(html).not.toContain('>Detail<');
    expect(html).toContain('role="switch"');
    expect(html).toMatch(/<h3[^>]*><button/);
  });

  test('omits switch for read-only skills and renders Nonaktif badge when inactive', () => {
    const builtinHtml = renderToStaticMarkup(
      createElement(SkillCard, {
        skill: makeSkill({
          id: '10000000-0000-4000-8000-000000000011',
          slug: 'stok',
          name: 'Cek Stok',
          description: 'Pantau stok menipis',
          is_builtin: true,
          is_enabled: true,
        }),
        isToggling: false,
        onSelect: () => {},
        onToggleEnabled: () => {},
      }),
    );
    expect(builtinHtml).not.toContain('role="switch"');
    expect(builtinHtml).not.toContain('Bawaan');

    const disabledHtml = renderToStaticMarkup(
      createElement(SkillCard, {
        skill: makeSkill({
          id: '10000000-0000-4000-8000-000000000012',
          slug: 'arsip',
          name: 'Arsip Lama',
          is_builtin: false,
          is_enabled: false,
        }),
        isToggling: true,
        onSelect: () => {},
        onToggleEnabled: () => {},
      }),
    );
    expect(disabledHtml).not.toContain('>Nonaktif<');
    expect(disabledHtml).toContain('disabled=""');
  });
});

describe('SkillRowMobile presentation', () => {
  test('renders compact mobile row with 44px touch targets and valid stretched button', () => {
    const html = renderToStaticMarkup(
      createElement(SkillRowMobile, {
        skill: makeSkill({
          id: '10000000-0000-4000-8000-000000000013',
          slug: 'promo',
          name: 'Draf Promo',
          description: 'Susun draf promosi akhir pekan',
          instructions: 'INSTRUKSI_RAHASIA_MOBILE',
          is_builtin: false,
          is_enabled: true,
        }),
        isToggling: false,
        onSelect: () => {},
        onToggleEnabled: () => {},
      }),
    );

    expect(html).toContain('Draf Promo');
    expect(html).toContain('/promo');
    expect(html).toContain('min-h-11');
    expect(html).toContain('role="switch"');
    expect(html).not.toContain('Bawaan');
    expect(html).not.toContain('Kustom');
    expect(html).not.toContain('INSTRUKSI_RAHASIA_MOBILE');
    expect(html).toMatch(/<h3[^>]*><button/);
  });

  test('renders chevron indicator instead of switch for read-only skills on mobile', () => {
    const html = renderToStaticMarkup(
      createElement(SkillRowMobile, {
        skill: makeSkill({
          id: '10000000-0000-4000-8000-000000000014',
          slug: 'penjualan',
          name: 'Ringkasan Penjualan',
          is_builtin: true,
          is_enabled: true,
        }),
        isToggling: false,
        onSelect: () => {},
        onToggleEnabled: () => {},
      }),
    );

    expect(html).not.toContain('role="switch"');
    expect(html).not.toContain('Bawaan');
    expect(html).toContain('Ringkasan Penjualan');
  });
});

describe('SkillsToolbar, SkillsEmptyState, and SkillsLoadingSkeleton', () => {
  test('hides reset filter when inactive with p-1 focus ring padding and shows clear button on search', () => {
    const idleHtml = renderToStaticMarkup(
      createElement(SkillsToolbar, {
        searchQuery: '',
        hasActiveFilter: false,
        isRefreshDisabled: true,
        isRefreshing: false,
        onSearchChange: () => {},
        onResetFilters: () => {},
        onRefresh: () => {},
      }),
    );
    expect(idleHtml).toContain('aria-hidden="true"');
    expect(idleHtml).toContain('inert=""');
    expect(idleHtml).toContain('p-1');
    expect(idleHtml).not.toContain('Bersihkan pencarian');
    expect(idleHtml).toContain('disabled:pointer-events-auto');

    const activeHtml = renderToStaticMarkup(
      createElement(SkillsToolbar, {
        searchQuery: 'stok',
        hasActiveFilter: true,
        isRefreshDisabled: false,
        isRefreshing: true,
        onSearchChange: () => {},
        onResetFilters: () => {},
        onRefresh: () => {},
      }),
    );
    expect(activeHtml).toContain('Bersihkan pencarian');
    expect(activeHtml).toContain('animate-spin');
    expect(activeHtml).toContain('sm:pr-10');
  });

  test('renders contextual empty states and footerless card skeletons', () => {
    const filteredHtml = renderToStaticMarkup(
      createElement(SkillsEmptyState, {
        hasActiveFilter: true,
        onResetFilters: () => {},
      }),
    );
    expect(filteredHtml).toContain('Tidak ada skill yang cocok');
    expect(filteredHtml).toContain('Reset filter');

    const bareHtml = renderToStaticMarkup(
      createElement(SkillsEmptyState, {
        hasActiveFilter: false,
        onResetFilters: () => {},
      }),
    );
    expect(bareHtml).toContain('Belum ada skill');
    expect(bareHtml).not.toContain('Reset filter');

    const skeletonHtml = renderToStaticMarkup(createElement(SkillsLoadingSkeleton));
    expect(skeletonHtml).not.toContain('w-32');
  });
});

describe('SkillDetailBody inline edit presentation', () => {
  test('renders hover-pen controls for title and slug, editable description input, and instructions textarea', () => {
    const html = renderToStaticMarkup(
      createElement(SkillDetailBody, {
        skill: makeSkill({
          id: '10000000-0000-4000-8000-000000000020',
          slug: 'stok',
          name: 'Cek Stok',
          description: 'Cek stok menipis',
          instructions: 'Langkah 1: cek produk.',
          is_builtin: true,
          is_enabled: true,
        }),
        allSkills: SKILLS,
        isSaving: false,
        isToggling: false,
        onInlineUpdate: async () => ({ ok: true, error: null }),
        onToggleEnabled: () => {},
        onUseInChat: () => {},
        onDelete: () => {},
      }),
    );

    expect(html).toContain('Cek Stok');
    expect(html).toContain('/stok');
    expect(html).toContain('aria-label="Ubah nama skill Cek Stok"');
    expect(html).toContain('aria-label="Ubah perintah skill /stok"');
    expect(html).toContain('min-h-11');
    expect(html).toContain('hover:hover');
    expect(html).toContain('<input');
    expect(html).toContain('<textarea');
    expect(html).toContain('Cek stok menipis');
    expect(html).toContain('Langkah 1: cek produk.');
    expect(html).not.toContain('Duplikat untuk Ubah');
    expect(html).toContain('Gunakan di Chat');
  });

  test('shows toggle and delete for editable skills and disables chat when inactive', () => {
    const html = renderToStaticMarkup(
      createElement(SkillDetailBody, {
        skill: makeSkill({
          id: '10000000-0000-4000-8000-000000000022',
          slug: 'pause',
          name: 'Skill Jeda',
          is_builtin: false,
          is_enabled: false,
        }),
        allSkills: SKILLS,
        isSaving: false,
        isToggling: false,
        onInlineUpdate: async () => ({ ok: true, error: null }),
        onToggleEnabled: () => {},
        onUseInChat: () => {},
        onDelete: () => {},
      }),
    );

    expect(html).not.toContain('>Nonaktif<');
    expect(html).toContain('role="switch"');
    expect(html).toContain('Hapus');
    expect(html).toContain('text-red-800');
    expect(html).toContain('disabled=""');
    expect(html).toContain('Aktifkan skill ini');
  });
});
