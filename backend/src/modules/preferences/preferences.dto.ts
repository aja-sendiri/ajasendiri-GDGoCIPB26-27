import { z } from 'zod';
import { timestampSchema } from '../../lib/db-helpers.js';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;

export const themePreferenceSchema = z.enum(THEME_PREFERENCES);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;

export const USER_PREFERENCE_COLUMNS =
  'user_id, theme_preference, created_at, updated_at';

export const USER_WORKSPACE_PREFERENCE_COLUMNS =
  'user_id, workspace_id, last_conversation_id, created_at, updated_at';

export const userPreferenceRowSchema = z.object({
  user_id: z.string(),
  theme_preference: themePreferenceSchema,
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

export type UserPreferenceRecord = z.infer<typeof userPreferenceRowSchema>;

export const userWorkspacePreferenceRowSchema = z.object({
  user_id: z.string(),
  workspace_id: z.string(),
  last_conversation_id: z.string().nullable(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

export type UserWorkspacePreferenceRecord = z.infer<
  typeof userWorkspacePreferenceRowSchema
>;

export interface UserPreferenceResource {
  readonly theme_preference: ThemePreference;
  readonly persisted: boolean;
}

export interface WorkspacePreferenceResource {
  readonly workspace_id: string;
  readonly last_conversation_id: string | null;
}

export interface UpdateUserPreferenceDto {
  readonly theme_preference: ThemePreference;
}

export interface UpdateWorkspacePreferenceDto {
  readonly workspace_id: string;
  readonly last_conversation_id: string | null;
}

export interface PreferencesRepository {
  findUserPreference(userId: string): Promise<UserPreferenceRecord | null>;
  upsertUserPreference(
    userId: string,
    themePreference: ThemePreference,
  ): Promise<UserPreferenceRecord>;
  workspaceExistsForOwner(
    workspaceId: string,
    userId: string,
  ): Promise<boolean>;
  conversationExistsForUserWorkspace(
    conversationId: string,
    userId: string,
    workspaceId: string,
  ): Promise<boolean>;
  findWorkspacePreference(
    userId: string,
    workspaceId: string,
  ): Promise<UserWorkspacePreferenceRecord | null>;
  upsertWorkspacePreference(
    userId: string,
    workspaceId: string,
    lastConversationId: string | null,
  ): Promise<UserWorkspacePreferenceRecord>;
}
