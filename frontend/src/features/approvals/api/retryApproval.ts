import { apiRequest } from '@/lib/api-client';
import { isActionDraft } from '@/features/approvals/types/schema';
import type { ActionDraft } from '@/features/approvals/types/schema';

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
