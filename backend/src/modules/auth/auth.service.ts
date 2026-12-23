import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppException } from '../../exceptions/app-exception.js';
import { createSupabaseUserClient, getSupabaseAdmin } from '../../lib/supabase.js';
import { ensureDefaultWorkspace } from '../workspaces/workspaces.service.js';
import type {
  AuthAuditLogInputDto,
  AuthRepository,
  ProfileRowDto,
  ProfileUpdatePayloadDto,
  UpdateProfileDto,
} from './auth.dto.js';

const PROFILE_COLUMNS =
  'id, full_name, business_name, avatar_url, notify_in_app, notify_email, created_at, updated_at';

const profileRowSchema = z.object({
  id: z.string(),
  full_name: z.string().nullable(),
  business_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  notify_in_app: z.boolean(),
  notify_email: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

function parseProfileRow(raw: unknown): ProfileRowDto {
  const parsed = profileRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Database row for profiles failed validation');
  }
  return parsed.data;
}

function buildProfileUpdatePayload(input: UpdateProfileDto): ProfileUpdatePayloadDto {
  return {
    ...(input.full_name !== undefined ? { full_name: input.full_name } : {}),
    ...(input.business_name !== undefined ? { business_name: input.business_name } : {}),
    ...(input.notify_in_app !== undefined ? { notify_in_app: input.notify_in_app } : {}),
    ...(input.notify_email !== undefined ? { notify_email: input.notify_email } : {}),
  };
}

export const supabaseAuthRepository: AuthRepository = {
  async findProfileById(userId: string): Promise<ProfileRowDto | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, error.message);
    }

    if (data === null) {
      return null;
    }

    return parseProfileRow(data);
  },

  async updateProfileById(
    userId: string,
    updates: ProfileUpdatePayloadDto,
  ): Promise<ProfileRowDto | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select(PROFILE_COLUMNS)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, error.message);
    }

    if (data === null) {
      return null;
    }

    return parseProfileRow(data);
  },

  async recordAuditLog(entry: AuthAuditLogInputDto): Promise<void> {
    try {
      const defaultWorkspace = await ensureDefaultWorkspace(entry.user_id);
      const supabase = getSupabaseAdmin();
      const { error } = await supabase.from('audit_logs').insert({
        ...entry,
        workspace_id: defaultWorkspace.id,
      });
      if (error !== null) {
        console.error('Failed to write audit log:', error.message);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Failed to write audit log:', message);
    }
  },

  async signOutUser(accessToken: string): Promise<void> {
    if (env.supabaseUrl === '' || env.supabaseAnonKey === '') {
      return;
    }

    try {
      const supabase = createSupabaseUserClient(accessToken);
      const { error } = await supabase.auth.signOut();
      if (error !== null) {
        console.error('Failed to sign out user session:', error.message);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Failed to sign out user session:', message);
    }
  },
};

export async function getProfile(
  userId: string,
  repo: AuthRepository = supabaseAuthRepository,
): Promise<ProfileRowDto> {
  const profile = await repo.findProfileById(userId);
  if (profile === null) {
    throw new AppException(404, 'Profile not found');
  }
  return profile;
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileDto,
  repo: AuthRepository = supabaseAuthRepository,
): Promise<ProfileRowDto> {
  const updates = buildProfileUpdatePayload(input);
  const fields = Object.keys(updates);
  if (fields.length === 0) {
    throw new AppException(400, 'At least one profile field must be provided');
  }

  const profile = await repo.updateProfileById(userId, updates);
  if (profile === null) {
    throw new AppException(404, 'Profile not found');
  }

  await repo.recordAuditLog({
    user_id: userId,
    entity_type: 'profile',
    entity_id: userId,
    event: 'profile.updated',
    metadata: { fields },
  });

  return profile;
}

export async function recordLogout(
  userId: string,
  accessToken: string,
  repo: AuthRepository = supabaseAuthRepository,
): Promise<void> {
  await repo.recordAuditLog({
    user_id: userId,
    entity_type: 'profile',
    entity_id: userId,
    event: 'auth.logout',
    metadata: {},
  });

  await repo.signOutUser(accessToken);
}
