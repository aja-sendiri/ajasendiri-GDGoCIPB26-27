import { apiRequest } from '@/lib/api-client';
import { isContextResource } from '../types/schema';
import type { ContextResource } from '../types/schema';

export function getContext(signal?: AbortSignal): Promise<ContextResource> {
  return apiRequest<ContextResource>(
    '/api/context',
    isContextResource,
    signal !== undefined ? { signal } : undefined,
  );
}
