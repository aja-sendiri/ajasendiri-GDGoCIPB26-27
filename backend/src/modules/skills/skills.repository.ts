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

function parseSkillRows(data: unknown): SkillRecord[] {
  const parsed = z.array(skillRowSchema).safeParse(data ?? []);
  if (!parsed.success) {
    throw new AppException(500, 'Database rows for skills failed validation.');
  }
  return parsed.data;
}

function parseSingleSkillRow(data: unknown): SkillRecord {
  const parsed = skillRowSchema.safeParse(data);
  if (!parsed.success) {
    throw new AppException(500, 'Database row for skills failed validation.');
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

    if (builtinRes.error !== null || customRes.error !== null) {
      throw new AppException(500, 'Failed to list skills.');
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
      throw new AppException(500, 'Failed to read skill.');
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
      throw new AppException(500, 'Failed to read skill.');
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
      throw new AppException(500, 'Failed to check built-in skill slug.');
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
      throw new AppException(500, 'Failed to check workspace skill slug.');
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
      throw new AppException(500, 'Failed to delete skill.');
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
      throw new AppException(500, 'Failed to load message skills.');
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

    if (builtinRes.error !== null || customRes.error !== null) {
      throw new AppException(500, 'Failed to load skill instructions.');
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
