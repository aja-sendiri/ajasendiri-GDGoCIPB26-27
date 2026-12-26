import { z } from 'zod';
import { timestampSchema } from '../../lib/db-helpers.js';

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

export const MAX_SKILL_SLUG_CHARS = 40;
export const MIN_SKILL_SLUG_CHARS = 2;
export const MAX_SKILL_NAME_CHARS = 60;
export const MIN_SKILL_NAME_CHARS = 2;
export const MAX_SKILL_DESCRIPTION_CHARS = 160;
export const MAX_SKILL_INSTRUCTIONS_CHARS = 1500;
export const MAX_SKILL_IDS_PER_MESSAGE = 3;
export const MAX_TOTAL_SKILLS_CHARS = 4000;

export const SKILL_COLUMNS =
  'id, workspace_id, user_id, slug, name, description, icon, instructions, is_builtin, is_enabled, overrides_builtin_slug, created_at, updated_at';

export const skillRowSchema = z.object({
  id: z.string(),
  workspace_id: z.string().nullable(),
  user_id: z.string().nullable(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  icon: skillIconSchema,
  instructions: z.string(),
  is_builtin: z.boolean(),
  is_enabled: z.boolean(),
  overrides_builtin_slug: z.string().nullable().optional().default(null),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

export type SkillRecord = z.infer<typeof skillRowSchema>;

export interface SkillResource {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly icon: SkillIconName;
  readonly instructions: string;
  readonly is_builtin: boolean;
  readonly is_enabled: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ListSkillsQueryDto {
  readonly q?: string | undefined;
  readonly enabled?: boolean | undefined;
}

export interface CreateSkillDto {
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly icon: SkillIconName;
  readonly instructions: string;
  readonly is_enabled: boolean;
}

export interface UpdateSkillDto {
  readonly slug?: string | undefined;
  readonly name?: string | undefined;
  readonly description?: string | undefined;
  readonly icon?: SkillIconName | undefined;
  readonly instructions?: string | undefined;
  readonly is_enabled?: boolean | undefined;
}

export interface SkillPromptEntry {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly instructions: string;
}

export interface SkillsRepository {
  listAccessible(userId: string, workspaceId: string): Promise<SkillRecord[]>;
  findByIdForAccess(
    id: string,
    userId: string,
    workspaceId: string,
  ): Promise<SkillRecord | null>;
  findBuiltinBySlug(slug: string): Promise<SkillRecord | null>;
  findCustomBySlug(
    userId: string,
    workspaceId: string,
    slug: string,
  ): Promise<SkillRecord | null>;
  findCustomByOverrideSlug?(
    userId: string,
    workspaceId: string,
    builtinSlug: string,
  ): Promise<SkillRecord | null>;
  createCustom(
    userId: string,
    workspaceId: string,
    input: CreateSkillDto,
  ): Promise<SkillRecord>;
  createCustomOverride?(
    userId: string,
    workspaceId: string,
    builtinSlug: string,
    input: CreateSkillDto,
  ): Promise<SkillRecord>;
  updateCustom(
    id: string,
    userId: string,
    workspaceId: string,
    input: UpdateSkillDto,
  ): Promise<SkillRecord | null>;
  deleteCustom(
    id: string,
    userId: string,
    workspaceId: string,
  ): Promise<boolean>;
  listEnabledSkillsByMessageId?(
    messageId: string,
    userId: string,
    workspaceId: string,
  ): Promise<SkillPromptEntry[]>;
}
