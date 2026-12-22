import { apiRequest } from '@/lib/api-client';
import {
  isNullData,
  isWorkspace,
  isWorkspacesListResponse,
  type UpdateWorkspacePayload,
  type Workspace,
  type WorkspacesListResponse,
} from './workspaces.types';

export async function fetchWorkspaces(signal?: AbortSignal): Promise<WorkspacesListResponse> {
  return apiRequest('/api/workspaces', isWorkspacesListResponse, {
    skipWorkspaceHeader: true,
    ...(signal !== undefined ? { signal } : {}),
  });
}

export async function createWorkspaceRequest(
  name: string,
  signal?: AbortSignal,
): Promise<Workspace> {
  return apiRequest('/api/workspaces', isWorkspace, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
    skipWorkspaceHeader: true,
    ...(signal !== undefined ? { signal } : {}),
  });
}

export async function updateWorkspaceRequest(
  id: string,
  payload: UpdateWorkspacePayload,
  signal?: AbortSignal,
): Promise<Workspace> {
  if (payload.is_default === true && payload.name === undefined) {
    return apiRequest(
      `/api/workspaces/${encodeURIComponent(id)}/default`,
      isWorkspace,
      {
        method: 'PATCH',
        skipWorkspaceHeader: true,
        ...(signal !== undefined ? { signal } : {}),
      },
    );
  }

  return apiRequest(`/api/workspaces/${encodeURIComponent(id)}`, isWorkspace, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    skipWorkspaceHeader: true,
    ...(signal !== undefined ? { signal } : {}),
  });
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
