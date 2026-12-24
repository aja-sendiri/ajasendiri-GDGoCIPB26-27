import {
  isContextDownloadResource,
  type ContextDownloadResource,
} from '@/features/chat/types/schema';
import { apiRequest } from '@/lib/api-client';

export interface GetContextDownloadUrlParams {
  readonly id: string;
  readonly workspaceId: string;
  readonly signal?: AbortSignal;
}

export function isSafeDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function getContextDownloadUrl(
  params: GetContextDownloadUrlParams,
): Promise<ContextDownloadResource> {
  return apiRequest(
    `/api/contexts/${encodeURIComponent(params.id)}/download`,
    isContextDownloadResource,
    {
      method: 'GET',
      workspaceId: params.workspaceId,
      signal: params.signal,
    },
  );
}
