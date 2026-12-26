import type { SkillResource } from '@/features/skills/types/schema';

export type SkillStatusFilter = 'all' | 'enabled' | 'disabled';

export interface FilterSkillsInput {
  readonly statusFilter: SkillStatusFilter;
  readonly searchQuery: string;
}

export interface SkillStatusCounts {
  readonly all: number;
  readonly enabled: number;
  readonly disabled: number;
}

export function filterSkills(
  items: readonly SkillResource[],
  input: FilterSkillsInput,
): SkillResource[] {
  const query = input.searchQuery.trim().toLowerCase();
  return items
    .filter((item) => {
      if (input.statusFilter === 'enabled' && !item.is_enabled) {
        return false;
      }
      if (input.statusFilter === 'disabled' && item.is_enabled) {
        return false;
      }
      if (query === '') {
        return true;
      }
      return (
        item.name.toLowerCase().includes(query) ||
        item.slug.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query)
      );
    })
    .sort((left, right) => {
      const byName = left.name.localeCompare(right.name, 'id');
      if (byName !== 0) {
        return byName;
      }
      return left.slug.localeCompare(right.slug, 'id');
    });
}

export function countSkillsByStatus(items: readonly SkillResource[]): SkillStatusCounts {
  let enabled = 0;
  let disabled = 0;
  for (const item of items) {
    if (item.is_enabled) {
      enabled += 1;
    } else {
      disabled += 1;
    }
  }
  return {
    all: items.length,
    enabled,
    disabled,
  };
}

export function isSkillSlugTaken(
  items: readonly SkillResource[],
  slug: string,
  excludeId?: string | null,
): boolean {
  const normalized = slug.trim().toLowerCase();
  if (normalized === '') {
    return false;
  }
  return items.some(
    (item) => item.id !== excludeId && item.slug.trim().toLowerCase() === normalized,
  );
}

export function replaceSkillById(
  items: readonly SkillResource[],
  previousId: string,
  updated: SkillResource,
): SkillResource[] {
  return items.map((item) =>
    item.id === previousId || item.id === updated.id ? updated : item,
  );
}
