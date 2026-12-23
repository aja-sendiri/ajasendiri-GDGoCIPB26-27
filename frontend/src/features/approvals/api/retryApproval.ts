import { apiRequest } from '@/lib/api-client';
import { isActionDraft } from '../types/schema';
import type { ActionDraft } from '../types/schema';

export async function retryApproval(
  id: string,
  signal?: AbortSignal,
  workspaceId?: string | null,
): Promise<ActionDraft> {
  return apiRequest(`/api/approvals/${encodeURIComponent(id)}/retry`, isActionDraft, {
    method: 'POST',
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
  });
}
