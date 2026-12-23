import { apiRequest } from '@/lib/api-client';
import { isActionDraft } from '../types/schema';
import type { ActionDraft } from '../types/schema';

export type ApprovalDecisionPayload = 'approve' | 'reject';

export function buildDecisionBody(
  decision: ApprovalDecisionPayload,
  decisionNote?: string | null,
): string {
  const trimmed = decisionNote?.trim() ?? '';
  if (trimmed === '') {
    return JSON.stringify({ decision });
  }
  return JSON.stringify({ decision, decision_note: trimmed });
}

export async function decideApproval(
  id: string,
  decision: ApprovalDecisionPayload,
  signal?: AbortSignal,
  workspaceId?: string | null,
  decisionNote?: string | null,
): Promise<ActionDraft> {
  return apiRequest(`/api/approvals/${encodeURIComponent(id)}/decision`, isActionDraft, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: buildDecisionBody(decision, decisionNote),
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
  });
}
