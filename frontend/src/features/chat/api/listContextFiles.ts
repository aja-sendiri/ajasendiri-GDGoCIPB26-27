import { apiRequest } from '@/lib/api-client';
import {
  isContextsListResource,
  type ContextsListResource,
} from '../types/schema';

export interface ListContextFilesParams {
  readonly workspaceId: string;
  readonly signal?: AbortSignal;
}

export async function listContextFiles(
  params: ListContextFilesParams,
): Promise<ContextsListResource> {
  const query = new URLSearchParams({ workspace_id: params.workspaceId });
  return apiRequest(`/api/contexts?${query.toString()}`, isContextsListResource, {
    method: 'GET',
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
