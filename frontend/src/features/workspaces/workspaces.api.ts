import { apiRequest } from '@/lib/api-client';
import {
  DEFAULT_WORKSPACE_ICON,
  isAccountBusinessProfile,
  isNullData,
  isRawWorkspacePayload,
  isRawWorkspacesListPayload,
  normalizeWorkspacePayload,
  type UpdateWorkspacePayload,
  type Workspace,
  type WorkspaceIcon,
  type WorkspacesListResponse,
} from './workspaces.types';

export async function fetchAccountBusinessName(signal?: AbortSignal): Promise<string | null> {
  const profile = await apiRequest('/api/auth/me', isAccountBusinessProfile, {
    skipWorkspaceHeader: true,
    ...(signal !== undefined ? { signal } : {}),
  });
  const trimmed = profile.business_name?.trim() ?? '';
  return trimmed !== '' ? trimmed : null;
}

export async function fetchWorkspaces(signal?: AbortSignal): Promise<WorkspacesListResponse> {
  const response = await apiRequest('/api/workspaces', isRawWorkspacesListPayload, {
    skipWorkspaceHeader: true,
    ...(signal !== undefined ? { signal } : {}),
  });
  return {
    items: response.items.map(normalizeWorkspacePayload),
  };
}

export async function createWorkspaceRequest(
  name: string,
  icon: WorkspaceIcon = DEFAULT_WORKSPACE_ICON,
  signal?: AbortSignal,
): Promise<Workspace> {
  const raw = await apiRequest('/api/workspaces', isRawWorkspacePayload, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, icon }),
    skipWorkspaceHeader: true,
    ...(signal !== undefined ? { signal } : {}),
  });
  return normalizeWorkspacePayload(raw);
}

export async function updateWorkspaceRequest(
  id: string,
  payload: UpdateWorkspacePayload,
  signal?: AbortSignal,
): Promise<Workspace> {
  if (
    payload.is_default === true &&
    payload.name === undefined &&
    payload.icon === undefined
  ) {
    const raw = await apiRequest(
      `/api/workspaces/${encodeURIComponent(id)}/default`,
      isRawWorkspacePayload,
      {
        method: 'PATCH',
        skipWorkspaceHeader: true,
        ...(signal !== undefined ? { signal } : {}),
      },
    );
    return normalizeWorkspacePayload(raw);
  }

  const raw = await apiRequest(`/api/workspaces/${encodeURIComponent(id)}`, isRawWorkspacePayload, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    skipWorkspaceHeader: true,
    ...(signal !== undefined ? { signal } : {}),
  });
  return normalizeWorkspacePayload(raw);
}

export async function deleteWorkspaceRequest(
  id: string,
  signal?: AbortSignal,
): Promise<null> {
  return apiRequest(`/api/workspaces/${encodeURIComponent(id)}`, isNullData, {
    method: 'DELETE',
    skipWorkspaceHeader: true,
    ...(signal !== undefined ? { signal } : {}),
  });
}
