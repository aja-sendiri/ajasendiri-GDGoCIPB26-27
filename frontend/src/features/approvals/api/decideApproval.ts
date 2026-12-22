import { apiRequest } from '@/lib/api-client';
import { isActionDraft } from '../types/schema';
import type { ActionDraft } from '../types/schema';

export type ApprovalDecisionPayload = 'approve' | 'reject';

export async function decideApproval(
  id: string,
  decision: ApprovalDecisionPayload,
  signal?: AbortSignal,
  workspaceId?: string | null,
): Promise<ActionDraft> {
  return apiRequest(`/api/approvals/${encodeURIComponent(id)}/decision`, isActionDraft, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ decision }),
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
  });
}
