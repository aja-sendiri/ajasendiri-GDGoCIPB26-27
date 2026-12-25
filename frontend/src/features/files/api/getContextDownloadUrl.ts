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

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isSafeDownloadUrl(
  rawUrl: string,
  allowInsecureHttp = false,
): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.username !== '' || parsed.password !== '') {
      return false;
    }
    if (parsed.protocol === 'https:') {
      return parsed.hostname.trim() !== '';
    }
    if (parsed.protocol === 'http:') {
      return allowInsecureHttp && LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
    }
    return false;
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
