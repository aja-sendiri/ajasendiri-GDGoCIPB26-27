import { apiRequest } from '@/lib/api-client';
import {
  isContextsListResource,
  type ContextAiStatus,
  type ContextSourceType,
  type ContextsListResource,
} from '../types/schema';

export interface ListContextFilesParams {
  readonly workspaceId: string;
  readonly source_type?: ContextSourceType;
  readonly ai_status?: ContextAiStatus;
  readonly q?: string;
  readonly limit?: number;
  readonly offset?: number;
  readonly signal?: AbortSignal;
}

export function buildContextFilesQueryString(params: ListContextFilesParams): string {
  const query = new URLSearchParams({ workspace_id: params.workspaceId });
  if (params.source_type !== undefined) {
    query.set('source_type', params.source_type);
  }
  if (params.ai_status !== undefined) {
    query.set('ai_status', params.ai_status);
  }
  const trimmedQuery = params.q?.trim() ?? '';
  if (trimmedQuery !== '') {
    query.set('q', trimmedQuery);
  }
  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    query.set('offset', String(params.offset));
  }
  return query.toString();
}

export async function listContextFiles(
  params: ListContextFilesParams,
): Promise<ContextsListResource> {
  const queryString = buildContextFilesQueryString(params);
  return apiRequest(`/api/contexts?${queryString}`, isContextsListResource, {
    method: 'GET',
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
