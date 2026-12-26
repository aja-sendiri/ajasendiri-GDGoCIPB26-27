import { z } from 'zod';

export const SKILL_ICON_ALLOWLIST = [
  'sparkles',
  'package',
  'shopping-cart',
  'trending-up',
  'file-text',
  'bell',
  'flask-conical',
  'wrench',
  'calculator',
  'mail',
  'clipboard-list',
  'tag',
] as const;

export const skillIconSchema = z.enum(SKILL_ICON_ALLOWLIST);
export type SkillIconName = z.infer<typeof skillIconSchema>;

export const DEFAULT_SKILL_ICON: SkillIconName = 'sparkles';

export const SKILL_SLUG_MIN = 2;
export const SKILL_SLUG_MAX = 40;
export const SKILL_NAME_MIN = 2;
export const SKILL_NAME_MAX = 60;
export const SKILL_DESCRIPTION_MAX = 160;
export const SKILL_INSTRUCTIONS_MAX = 1500;
export const MAX_SKILLS_PER_MESSAGE = 3;

export const SKILL_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const skillResourceSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  icon: skillIconSchema,
  instructions: z.string().min(1),
  is_builtin: z.boolean(),
  is_enabled: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type SkillResource = z.infer<typeof skillResourceSchema>;

export const skillsListResourceSchema = z.object({
  items: z.array(skillResourceSchema),
});

export type SkillsListResource = z.infer<typeof skillsListResourceSchema>;

export interface CreateSkillPayload {
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly icon: SkillIconName;
  readonly instructions: string;
  readonly is_enabled: boolean;
}

export interface UpdateSkillPayload {
  readonly slug?: string;
  readonly name?: string;
  readonly description?: string;
  readonly icon?: SkillIconName;
  readonly instructions?: string;
  readonly is_enabled?: boolean;
}

export function isSkillResource(value: unknown): value is SkillResource {
  return skillResourceSchema.safeParse(value).success;
}

export function isSkillsListResource(value: unknown): value is SkillsListResource {
  return skillsListResourceSchema.safeParse(value).success;
}

export function isNullData(value: unknown): value is null {
  return value === null;
}

export function slugifySkillName(input: string): string {
  const normalized = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SKILL_SLUG_MAX)
    .replace(/-+$/g, '');
  return normalized;
}

export function buildDuplicateSkillSlug(baseSlug: string): string {
  const suffix = '-salinan';
  const maxBase = SKILL_SLUG_MAX - suffix.length;
  const trimmedBase = slugifySkillName(baseSlug).slice(0, maxBase).replace(/-+$/g, '');
  return trimmedBase !== '' ? `${trimmedBase}${suffix}` : 'skill-salinan';
}
