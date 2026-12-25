import { ApiError, apiRequest, isPlainObject } from '@/lib/api-client';
import { normalizeUuidParam } from '@/lib/url-state';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface UserPreferenceResource {
  readonly theme_preference: ThemePreference;
  readonly persisted: boolean;
}

export interface WorkspacePreferenceResource {
  readonly workspace_id: string;
  readonly last_conversation_id: string | null;
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function isUserPreferenceResource(
  value: unknown,
): value is UserPreferenceResource {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    isThemePreference(value.theme_preference) &&
    typeof value.persisted === 'boolean'
  );
}

export function isWorkspacePreferenceResource(
  value: unknown,
): value is WorkspacePreferenceResource {
  if (!isPlainObject(value)) {
    return false;
  }
  if (typeof value.workspace_id !== 'string' || normalizeUuidParam(value.workspace_id) === null) {
    return false;
  }
  if (value.last_conversation_id === null) {
    return true;
  }
  return (
    typeof value.last_conversation_id === 'string' &&
    normalizeUuidParam(value.last_conversation_id) !== null
  );
}

export function isNotFoundPreferenceError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 404;
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    error.status === 404
  );
}

export function isIgnorablePreferenceSyncError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }
  if (error instanceof ApiError) {
    return error.status === 0 || error.status >= 500 || error.code === 'NETWORK_ERROR';
  }
  if (typeof error === 'object' && error !== null) {
    const code = 'code' in error && typeof error.code === 'string' ? error.code : '';
    if (code === 'PGRST205' || code === '42P01' || code === 'NETWORK_ERROR') {
      return true;
    }
  }
  return false;
}

export async function getUserThemePreference(
  signal?: AbortSignal,
): Promise<UserPreferenceResource> {
  return apiRequest('/api/preferences', isUserPreferenceResource, {
    skipWorkspaceHeader: true,
    signal,
    silent: true,
  });
}

export async function updateUserThemePreference(
  themePreference: ThemePreference,
): Promise<UserPreferenceResource> {
  return apiRequest('/api/preferences', isUserPreferenceResource, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme_preference: themePreference }),
    skipWorkspaceHeader: true,
    silent: true,
  });
}

export async function getWorkspaceLastConversation(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<WorkspacePreferenceResource> {
  const encodedId = encodeURIComponent(workspaceId);
  return apiRequest(
    `/api/preferences/workspace?workspace_id=${encodedId}`,
    isWorkspacePreferenceResource,
    {
      skipWorkspaceHeader: true,
      signal,
      silent: true,
    },
  );
}

export async function updateWorkspaceLastConversation(
  workspaceId: string,
  lastConversationId: string | null,
): Promise<WorkspacePreferenceResource> {
  return apiRequest('/api/preferences/workspace', isWorkspacePreferenceResource, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workspace_id: workspaceId,
      last_conversation_id: lastConversationId,
    }),
    skipWorkspaceHeader: true,
    silent: true,
  });
}
