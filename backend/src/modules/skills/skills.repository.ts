import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import {
  SKILL_COLUMNS,
  skillRowSchema,
  type SkillPromptEntry,
  type SkillRecord,
  type SkillsRepository,
} from './skills.dto.js';

const chatMessageSkillLinkRowSchema = z.object({
  skill_id: z.string(),
});

export function throwSanitizedSkillsDbError(
  operation: string,
  error: { readonly code?: string | undefined; readonly message: string },
  publicMessage: string,
): never {
  console.error(
    JSON.stringify({
      scope: 'skills_repository',
      operation,
      code: error.code ?? null,
    }),
  );
  throw new AppException(500, publicMessage);
}

function parseSkillRows(data: unknown): SkillRecord[] {
  const parsed = z.array(skillRowSchema).safeParse(data ?? []);
  if (!parsed.success) {
    throwSanitizedSkillsDbError(
      'parseSkillRows',
      { code: 'ZOD_VALIDATION', message: 'invalid skill rows' },
      'Data skill tidak valid.',
    );
  }
  return parsed.data;
}

function parseSingleSkillRow(data: unknown): SkillRecord {
  const parsed = skillRowSchema.safeParse(data);
  if (!parsed.success) {
    throwSanitizedSkillsDbError(
      'parseSingleSkillRow',
      { code: 'ZOD_VALIDATION', message: 'invalid skill row' },
      'Data skill tidak valid.',
    );
  }
  return parsed.data;
}

export const defaultSkillsRepository: SkillsRepository = {
  async listAccessible(userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const [builtinRes, customRes] = await Promise.all([
      supabase
        .from('skills')
        .select(SKILL_COLUMNS)
        .eq('is_builtin', true)
        .is('workspace_id', null)
        .order('slug', { ascending: true }),
      supabase
        .from('skills')
        .select(SKILL_COLUMNS)
        .eq('is_builtin', false)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .order('updated_at', { ascending: false }),
    ]);

    const dbError = builtinRes.error ?? customRes.error;
    if (dbError !== null) {
      throwSanitizedSkillsDbError('listAccessible', dbError, 'Gagal memuat daftar skill.');
    }

    return [...parseSkillRows(builtinRes.data), ...parseSkillRows(customRes.data)];
  },

  async findByIdForAccess(id, userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const builtinRes = await supabase
      .from('skills')
      .select(SKILL_COLUMNS)
      .eq('id', id)
      .eq('is_builtin', true)
      .is('workspace_id', null)
      .maybeSingle();

    if (builtinRes.error !== null) {
      throwSanitizedSkillsDbError('findByIdForAccess.builtin', builtinRes.error, 'Gagal memuat detail skill.');
    }
    if (builtinRes.data !== null) {
      return parseSingleSkillRow(builtinRes.data);
    }

    const customRes = await supabase
      .from('skills')
      .select(SKILL_COLUMNS)
      .eq('id', id)
      .eq('is_builtin', false)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (customRes.error !== null) {
      throwSanitizedSkillsDbError('findByIdForAccess.custom', customRes.error, 'Gagal memuat detail skill.');
    }
    if (customRes.data === null) {
      return null;
    }

    return parseSingleSkillRow(customRes.data);
  },

  async findBuiltinBySlug(slug) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('skills')
      .select(SKILL_COLUMNS)
      .eq('is_builtin', true)
      .is('workspace_id', null)
      .eq('slug', slug)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedSkillsDbError('findBuiltinBySlug', error, 'Gagal memeriksa slug skill bawaan.');
    }
    return data !== null ? parseSingleSkillRow(data) : null;
  },

  async findCustomBySlug(userId, workspaceId, slug) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('skills')
      .select(SKILL_COLUMNS)
      .eq('is_builtin', false)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .eq('slug', slug)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedSkillsDbError(
        'findCustomBySlug',
        error,
        'Gagal memeriksa slug skill di workspace ini.',
      );
    }
    return data !== null ? parseSingleSkillRow(data) : null;
  },

  async findCustomByOverrideSlug(userId, workspaceId, builtinSlug) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('skills')
      .select(SKILL_COLUMNS)
      .eq('is_builtin', false)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .eq('overrides_builtin_slug', builtinSlug)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedSkillsDbError(
        'findCustomByOverrideSlug',
        error,
        'Gagal memeriksa penyesuaian skill di workspace ini.',
      );
    }
    return data !== null ? parseSingleSkillRow(data) : null;
  },

  async createCustom(userId, workspaceId, input) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('skills')
      .insert({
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
      })
      .select(SKILL_COLUMNS)
      .single();

    if (error !== null) {
      throw error;
    }
    return parseSingleSkillRow(data);
  },

  async createCustomOverride(userId, workspaceId, builtinSlug, input) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('skills')
      .insert({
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
      })
      .select(SKILL_COLUMNS)
      .single();

    if (error !== null) {
      throw error;
    }
    return parseSingleSkillRow(data);
  },

  async updateCustom(id, userId, workspaceId, input) {
    const supabase = getSupabaseAdmin();
    const patch: Record<string, unknown> = {};
    if (input.slug !== undefined) {
      patch.slug = input.slug;
    }
    if (input.name !== undefined) {
      patch.name = input.name;
    }
    if (input.description !== undefined) {
      patch.description = input.description;
    }
    if (input.icon !== undefined) {
      patch.icon = input.icon;
    }
    if (input.instructions !== undefined) {
      patch.instructions = input.instructions;
    }
    if (input.is_enabled !== undefined) {
      patch.is_enabled = input.is_enabled;
    }

    const { data, error } = await supabase
      .from('skills')
      .update(patch)
      .eq('id', id)
      .eq('is_builtin', false)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .select(SKILL_COLUMNS)
      .maybeSingle();

    if (error !== null) {
      throw error;
    }
    return data !== null ? parseSingleSkillRow(data) : null;
  },

  async deleteCustom(id, userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('skills')
      .delete()
      .eq('id', id)
      .eq('is_builtin', false)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .select('id');

    if (error !== null) {
      throwSanitizedSkillsDbError('deleteCustom', error, 'Gagal menghapus skill.');
    }
    return Array.isArray(data) && data.length > 0;
  },

  async listEnabledSkillsByMessageId(messageId, userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const linksRes = await supabase
      .from('chat_message_skills')
      .select('skill_id')
      .eq('message_id', messageId);

    if (linksRes.error !== null) {
      throwSanitizedSkillsDbError(
        'listEnabledSkillsByMessageId.links',
        linksRes.error,
        'Gagal memuat skill pada pesan.',
      );
    }

    const parsedLinks = z
      .array(chatMessageSkillLinkRowSchema)
      .safeParse(linksRes.data ?? []);
    if (!parsedLinks.success || parsedLinks.data.length === 0) {
      return [];
    }

    const orderedIds = Array.from(new Set(parsedLinks.data.map((row) => row.skill_id)));
    const [builtinRes, customRes] = await Promise.all([
      supabase
        .from('skills')
        .select(SKILL_COLUMNS)
        .eq('is_builtin', true)
        .is('workspace_id', null)
        .eq('is_enabled', true)
        .in('id', orderedIds),
      supabase
        .from('skills')
        .select(SKILL_COLUMNS)
        .eq('is_builtin', false)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .eq('is_enabled', true)
        .in('id', orderedIds),
    ]);

    const dbError = builtinRes.error ?? customRes.error;
    if (dbError !== null) {
      throwSanitizedSkillsDbError(
        'listEnabledSkillsByMessageId.skills',
        dbError,
        'Gagal memuat instruksi skill.',
      );
    }

    const byId = new Map<string, SkillPromptEntry>();
    for (const row of [...parseSkillRows(builtinRes.data), ...parseSkillRows(customRes.data)]) {
      byId.set(row.id, {
        id: row.id,
        slug: row.slug,
        name: row.name,
        instructions: row.instructions,
      });
    }

    const entries: SkillPromptEntry[] = [];
    for (const id of orderedIds) {
      const entry = byId.get(id);
      if (entry !== undefined) {
        entries.push(entry);
      }
    }
    return entries;
  },
};
