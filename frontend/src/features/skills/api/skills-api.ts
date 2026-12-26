import { apiRequest } from '@/lib/api-client';
import {
  isNullData,
  isSkillResource,
  isSkillsListResource,
  type CreateSkillPayload,
  type SkillResource,
  type SkillsListResource,
  type UpdateSkillPayload,
} from '@/features/skills/types/schema';

export interface ListSkillsParams {
  readonly workspaceId: string;
  readonly q?: string;
  readonly enabled?: boolean;
  readonly signal?: AbortSignal;
}

export async function listSkills(
  params: ListSkillsParams,
  request: typeof apiRequest = apiRequest,
): Promise<SkillsListResource> {
  const search = new URLSearchParams();
  if (params.q !== undefined && params.q.trim() !== '') {
    search.set('q', params.q.trim());
  }
  if (params.enabled !== undefined) {
    search.set('enabled', params.enabled ? 'true' : 'false');
  }
  const queryString = search.toString();
  const path = queryString !== '' ? `/api/skills?${queryString}` : '/api/skills';

  return request(path, isSkillsListResource, {
    method: 'GET',
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}

export async function createSkill(
  workspaceId: string,
  payload: CreateSkillPayload,
  request: typeof apiRequest = apiRequest,
): Promise<SkillResource> {
  return request('/api/skills', isSkillResource, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    workspaceId,
  });
}

export async function updateSkill(
  workspaceId: string,
  id: string,
  payload: UpdateSkillPayload,
  request: typeof apiRequest = apiRequest,
): Promise<SkillResource> {
  return request(`/api/skills/${encodeURIComponent(id)}`, isSkillResource, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    workspaceId,
  });
}

export async function deleteSkill(
  workspaceId: string,
  id: string,
  request: typeof apiRequest = apiRequest,
): Promise<void> {
  await request(`/api/skills/${encodeURIComponent(id)}`, isNullData, {
    method: 'DELETE',
    workspaceId,
  });
}
