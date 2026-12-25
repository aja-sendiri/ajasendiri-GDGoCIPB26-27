import { AppException } from '../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import {
  USER_PREFERENCE_COLUMNS,
  USER_WORKSPACE_PREFERENCE_COLUMNS,
  userPreferenceRowSchema,
  userWorkspacePreferenceRowSchema,
  type PreferencesRepository,
  type UserPreferenceRecord,
  type UserWorkspacePreferenceRecord,
} from './preferences.dto.js';

export function throwSanitizedPreferencesDbError(
  operation: string,
  error: { readonly code?: string | undefined; readonly message: string },
  publicMessage: string,
): never {
  console.error(
    JSON.stringify({
      scope: 'preferences_repository',
      operation,
      code: error.code ?? null,
    }),
  );
  throw new AppException(500, publicMessage);
}

function parseUserPreferenceRow(data: unknown): UserPreferenceRecord {
  const parsed = userPreferenceRowSchema.safeParse(data);
  if (!parsed.success) {
    throwSanitizedPreferencesDbError(
      'parseUserPreferenceRow',
      { code: 'ZOD_VALIDATION', message: 'invalid user preference row' },
      'Data preferensi pengguna tidak valid.',
    );
  }
  return parsed.data;
}

function parseWorkspacePreferenceRow(data: unknown): UserWorkspacePreferenceRecord {
  const parsed = userWorkspacePreferenceRowSchema.safeParse(data);
  if (!parsed.success) {
    throwSanitizedPreferencesDbError(
      'parseWorkspacePreferenceRow',
      { code: 'ZOD_VALIDATION', message: 'invalid workspace preference row' },
      'Data preferensi workspace tidak valid.',
    );
  }
  return parsed.data;
}

export const defaultPreferencesRepository: PreferencesRepository = {
  async findUserPreference(userId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('user_preferences')
      .select(USER_PREFERENCE_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedPreferencesDbError(
        'findUserPreference',
        error,
        'Gagal memuat preferensi pengguna.',
      );
    }
    return data !== null ? parseUserPreferenceRow(data) : null;
  },

  async upsertUserPreference(userId, themePreference) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('user_preferences')
      .upsert(
        {
          user_id: userId,
          theme_preference: themePreference,
        },
        { onConflict: 'user_id' },
      )
      .select(USER_PREFERENCE_COLUMNS)
      .single();

    if (error !== null) {
      throwSanitizedPreferencesDbError(
        'upsertUserPreference',
        error,
        'Gagal menyimpan preferensi pengguna.',
      );
    }
    return parseUserPreferenceRow(data);
  },

  async workspaceExistsForOwner(workspaceId, userId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('workspaces')
      .select('id')
      .eq('id', workspaceId)
      .eq('owner_id', userId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedPreferencesDbError(
        'workspaceExistsForOwner',
        error,
        'Gagal memverifikasi kepemilikan workspace.',
      );
    }
    return data !== null;
  },

  async conversationExistsForUserWorkspace(conversationId, userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', conversationId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedPreferencesDbError(
        'conversationExistsForUserWorkspace',
        error,
        'Gagal memverifikasi percakapan.',
      );
    }
    return data !== null;
  },

  async findWorkspacePreference(userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('user_workspace_preferences')
      .select(USER_WORKSPACE_PREFERENCE_COLUMNS)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedPreferencesDbError(
        'findWorkspacePreference',
        error,
        'Gagal memuat preferensi workspace.',
      );
    }
    return data !== null ? parseWorkspacePreferenceRow(data) : null;
  },

  async upsertWorkspacePreference(userId, workspaceId, lastConversationId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('user_workspace_preferences')
      .upsert(
        {
          user_id: userId,
          workspace_id: workspaceId,
          last_conversation_id: lastConversationId,
        },
        { onConflict: 'user_id,workspace_id' },
      )
      .select(USER_WORKSPACE_PREFERENCE_COLUMNS)
      .single();

    if (error !== null) {
      throwSanitizedPreferencesDbError(
        'upsertWorkspacePreference',
        error,
        'Gagal menyimpan preferensi workspace.',
      );
    }
    return parseWorkspacePreferenceRow(data);
  },
};
