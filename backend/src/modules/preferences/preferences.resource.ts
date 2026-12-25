import type {
  UserPreferenceRecord,
  UserPreferenceResource,
  UserWorkspacePreferenceRecord,
  WorkspacePreferenceResource,
} from './preferences.dto.js';

export function toUserPreferenceResource(
  record: UserPreferenceRecord | null,
): UserPreferenceResource {
  return {
    theme_preference: record?.theme_preference ?? 'system',
    persisted: record !== null,
  };
}

export function toWorkspacePreferenceResource(
  workspaceId: string,
  record: UserWorkspacePreferenceRecord | null,
): WorkspacePreferenceResource {
  return {
    workspace_id: workspaceId,
    last_conversation_id: record?.last_conversation_id ?? null,
  };
}
