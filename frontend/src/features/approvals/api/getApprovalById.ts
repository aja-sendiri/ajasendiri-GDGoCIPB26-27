import { apiRequest } from '@/lib/api-client';
import { isActionDraftDetail } from '../types/schema';
import type { ActionDraftDetail } from '../types/schema';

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
