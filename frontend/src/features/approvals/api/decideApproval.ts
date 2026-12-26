import { apiRequest } from '@/lib/api-client';
import { isActionDraft } from '@/features/approvals/types/schema';
import type { ActionDraft } from '@/features/approvals/types/schema';

export type ApprovalDecisionPayload = 'approve' | 'reject';
export type ApprovalPermissionScope = 'once' | 'session' | 'always';

export function buildDecisionBody(
  decision: ApprovalDecisionPayload,
  decisionNote?: string | null,
  permissionScope?: ApprovalPermissionScope,
): string {
  const payload: Record<string, string> = { decision };
  const trimmed = decisionNote?.trim() ?? '';
  if (trimmed !== '') {
    payload.decision_note = trimmed;
  }
  if (decision === 'approve' && permissionScope !== undefined) {
    payload.permission_scope = permissionScope;
  }
  return JSON.stringify(payload);
}

export async function decideApproval(
  id: string,
  decision: ApprovalDecisionPayload,
  signal?: AbortSignal,
  workspaceId?: string | null,
  decisionNote?: string | null,
  permissionScope?: ApprovalPermissionScope,
): Promise<ActionDraft> {
  return apiRequest(`/api/approvals/${encodeURIComponent(id)}/decision`, isActionDraft, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: buildDecisionBody(decision, decisionNote, permissionScope),
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
  });
}
