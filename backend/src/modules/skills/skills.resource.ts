import type { SkillRecord, SkillResource } from './skills.dto.js';

export function toSkillResource(row: SkillRecord): SkillResource {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    icon: row.icon,
    instructions: row.instructions,
    is_builtin: row.is_builtin,
    is_enabled: row.is_enabled,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function toSkillsListResource(rows: readonly SkillRecord[]): {
  readonly items: SkillResource[];
} {
  return {
    items: rows.map(toSkillResource),
  };
}
