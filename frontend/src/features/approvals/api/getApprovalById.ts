import { apiRequest } from '@/lib/api-client';
import { isActionDraftDetail } from '@/features/approvals/types/schema';
import type { ActionDraftDetail } from '@/features/approvals/types/schema';

export async function getApprovalById(
  id: string,
  signal?: AbortSignal,
  workspaceId?: string | null,
): Promise<ActionDraftDetail> {
  return apiRequest(`/api/approvals/${encodeURIComponent(id)}`, isActionDraftDetail, {
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
  });
}
