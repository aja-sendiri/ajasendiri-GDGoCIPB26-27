import { apiRequest } from '@/lib/api-client';
import { isActionDraft } from '../types/schema';
import type { ActionDraft } from '../types/schema';

export async function getApprovalById(
  id: string,
  signal?: AbortSignal,
  workspaceId?: string | null,
): Promise<ActionDraft> {
  return apiRequest(`/api/approvals/${encodeURIComponent(id)}`, isActionDraft, {
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
  });
}
