import type { ActionDraftRowDto } from '../../approvals/approvals.dto.js';

const FORBIDDEN_PAYLOAD_KEYS = new Set([
  'user_id',
  'workspace_id',
  'status',
  'approved_at',
  'reviewed_at',
  'executed_at',
  'idempotency_key',
  'agent_run_id',
  'session_id',
  'message_id',
  '__proto__',
  'constructor',
  'prototype',
]);

function sanitizeDraftValue(value: unknown, depth = 0): unknown {
  if (depth > 8) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDraftValue(item, depth + 1));
  }
  if (typeof value === 'object' && value !== null) {
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      return sanitizeDraftPayload(value as Record<string, unknown>, depth + 1);
    }
  }
  return value;
}

export function sanitizeDraftPayload(
  payload: Record<string, unknown>,
  depth = 0,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (FORBIDDEN_PAYLOAD_KEYS.has(key)) {
      continue;
    }
    sanitized[key] = sanitizeDraftValue(value, depth);
  }
  return sanitized;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function findDuplicateWarning(
  existingPending: readonly ActionDraftRowDto[],
  actionType: string,
  title: string,
  totalAmount: number | null,
): string | null {
  const normalizedTitle = normalizeText(title);
  for (const row of existingPending) {
    if (row.action_type !== actionType) {
      continue;
    }
    const sameTitle = normalizeText(row.title) === normalizedTitle;
    const existingAmount = row.total_amount === null ? null : Number(row.total_amount);
    const sameAmount =
      totalAmount !== null &&
      existingAmount !== null &&
      Number.isFinite(existingAmount) &&
      existingAmount === totalAmount;

    if (sameTitle || sameAmount) {
      return `Terindikasi mirip dengan draf menunggu review: "${row.title}".`;
    }
  }
  return null;
}

export function buildDraftToolResult(
  row: ActionDraftRowDto,
  idempotentReplay: boolean,
  autoApproved: boolean,
  message: string,
) {
  return {
    ok: true,
    idempotent_replay: idempotentReplay,
    draft_id: row.id,
    action_type: row.action_type,
    title: row.title,
    summary: row.summary,
    status: row.status,
    duplicate_warning: row.duplicate_warning,
    auto_approved: autoApproved,
    message,
  };
}

export function isApprovedLikeStatus(status: ActionDraftRowDto['status']): boolean {
  return status === 'approved' || status === 'executing' || status === 'executed';
}
