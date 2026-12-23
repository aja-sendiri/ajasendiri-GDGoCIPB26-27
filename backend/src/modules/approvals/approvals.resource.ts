import { z } from 'zod';
import type {
  ApprovalAuditTrailItemDto,
  ApprovalContactSummaryDto,
  ApprovalContextFileSummaryDto,
  ApprovalDetailRelationsDto,
} from './approvals.detail.js';
import type {
  ActionDraftRowDto,
  ApprovalActionType,
  ApprovalDetailItemDto,
  ApprovalRiskLevel,
  ApprovalStatus,
  ApprovalStatusCountsDto,
  ApprovalsListWithMetaDto,
} from './approvals.dto.js';

export interface ActionDraftResource {
  readonly id: string;
  readonly action_type: ApprovalActionType;
  readonly action_label: string;
  readonly title: string;
  readonly summary: string | null;
  readonly confidence_score: number;
  readonly total_amount: number | null;
  readonly details: ApprovalDetailItemDto[];
  readonly status: ApprovalStatus;
  readonly duplicate_warning: string | null;
  readonly created_at: string;
  readonly reviewed_at: string | null;
  readonly executed_at: string | null;
  readonly rejection_reason: string | null;
  readonly execution_error: string | null;
  readonly retry_count: number;
  readonly contact_id: string | null;
  readonly context_file_id: string | null;
  readonly agent_run_id: string | null;
  readonly risk_level: ApprovalRiskLevel;
  readonly payload: Record<string, unknown>;
}

export interface ActionDraftDetailResource extends ActionDraftResource {
  readonly contact: ApprovalContactSummaryDto | null;
  readonly context_file: ApprovalContextFileSummaryDto | null;
  readonly audit_trail: ApprovalAuditTrailItemDto[];
}

export interface ApprovalsListMetaResource {
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly counts: ApprovalStatusCountsDto;
}

export interface ApprovalsListResource {
  readonly items: ActionDraftResource[];
  readonly meta?: ApprovalsListMetaResource | undefined;
}

const FORBIDDEN_PUBLIC_PAYLOAD_KEYS = new Set([
  'user_id',
  'workspace_id',
  'idempotency_key',
  'agent_run_id',
  'session_id',
  'message_id',
  '__proto__',
  'constructor',
  'prototype',
]);

const HIGH_RISK_AMOUNT = 10_000_000;
const MEDIUM_RISK_AMOUNT = 1_000_000;
const MUTATING_LEDGER_TYPES: ReadonlySet<ApprovalActionType> = new Set([
  'record_purchase',
  'record_sale',
  'stock_adjustment',
]);

const ACTION_TYPE_LABELS: Record<ApprovalActionType, string> = {
  record_purchase: 'Catat pembelian',
  record_sale: 'Catat penjualan',
  stock_adjustment: 'Penyesuaian stok',
  purchase_order_draft: 'Draf pesanan (PO)',
  invoice_draft: 'Draf invoice',
  followup_message: 'Tindak lanjut tagihan',
};

const detailItemSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  mono: z.boolean().optional(),
  fullWidth: z.boolean().optional(),
});

const payloadDetailsSchema = z.object({
  action_label: z.string().trim().min(1).optional(),
  details: z.array(detailItemSchema).optional(),
});

function parseNumeric(value: number | string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return parsed;
}

function clampConfidence(value: number | string | null): number {
  const parsed = parseNumeric(value);
  if (parsed === null) {
    return 0;
  }
  if (parsed < 0) {
    return 0;
  }
  if (parsed > 100) {
    return 100;
  }
  return parsed;
}

function formatRupiah(amount: number): string {
  return `Rp${new Intl.NumberFormat('id-ID').format(amount)}`;
}

function extractPayloadPresentation(
  row: ActionDraftRowDto,
  totalAmount: number | null,
): { readonly actionLabel: string; readonly details: ApprovalDetailItemDto[] } {
  const parsed = payloadDetailsSchema.safeParse(row.payload);
  const defaultLabel = ACTION_TYPE_LABELS[row.action_type];

  if (!parsed.success) {
    const fallbackDetails: ApprovalDetailItemDto[] =
      totalAmount === null ? [] : [{ label: 'Nominal', value: formatRupiah(totalAmount), mono: true }];
    return { actionLabel: defaultLabel, details: fallbackDetails };
  }

  const details =
    parsed.data.details !== undefined
      ? parsed.data.details
      : totalAmount === null
        ? []
        : [{ label: 'Nominal', value: formatRupiah(totalAmount), mono: true }];

  return {
    actionLabel: parsed.data.action_label ?? defaultLabel,
    details,
  };
}

function sanitizePublicValue(value: unknown, depth = 0): unknown {
  if (depth > 8) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizePublicValue(item, depth + 1));
  }
  if (typeof value === 'object' && value !== null) {
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      return sanitizePublicPayload(value as Record<string, unknown>, depth + 1);
    }
    return null;
  }
  return value;
}

function sanitizePublicPayload(
  payload: Record<string, unknown>,
  depth = 0,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (FORBIDDEN_PUBLIC_PAYLOAD_KEYS.has(key)) {
      continue;
    }
    sanitized[key] = sanitizePublicValue(value, depth);
  }
  return sanitized;
}

export function computeRiskLevel(
  actionType: ApprovalActionType,
  confidenceScore: number,
  totalAmount: number | null,
  duplicateWarning: string | null,
): ApprovalRiskLevel {
  if (
    duplicateWarning !== null ||
    confidenceScore < 60 ||
    (totalAmount !== null && totalAmount >= HIGH_RISK_AMOUNT)
  ) {
    return 'high';
  }
  if (
    confidenceScore < 85 ||
    MUTATING_LEDGER_TYPES.has(actionType) ||
    (totalAmount !== null && totalAmount >= MEDIUM_RISK_AMOUNT)
  ) {
    return 'medium';
  }
  return 'low';
}

export function toApprovalResource(row: ActionDraftRowDto): ActionDraftResource {
  const totalAmount = parseNumeric(row.total_amount);
  const confidenceScore = clampConfidence(row.confidence_score);
  const { actionLabel, details } = extractPayloadPresentation(row, totalAmount);

  return {
    id: row.id,
    action_type: row.action_type,
    action_label: actionLabel,
    title: row.title,
    summary: row.summary,
    confidence_score: confidenceScore,
    total_amount: totalAmount,
    details,
    status: row.status,
    duplicate_warning: row.duplicate_warning,
    created_at: row.created_at,
    reviewed_at: row.reviewed_at,
    executed_at: row.executed_at,
    rejection_reason: row.rejection_reason ?? null,
    execution_error: row.execution_error ?? null,
    retry_count: row.retry_count ?? 0,
    contact_id: row.contact_id ?? null,
    context_file_id: row.context_file_id ?? null,
    agent_run_id: row.agent_run_id ?? null,
    risk_level: computeRiskLevel(
      row.action_type,
      confidenceScore,
      totalAmount,
      row.duplicate_warning,
    ),
    payload: sanitizePublicPayload(row.payload),
  };
}

export function toApprovalDetailResource(
  row: ActionDraftRowDto,
  relations: ApprovalDetailRelationsDto,
): ActionDraftDetailResource {
  return {
    ...toApprovalResource(row),
    contact: relations.contact,
    context_file: relations.context_file,
    audit_trail: relations.audit_trail,
  };
}

export function toApprovalsListResource(
  rows: readonly ActionDraftRowDto[],
): ApprovalsListResource {
  return {
    items: rows.map(toApprovalResource),
  };
}

export function toApprovalsListWithMetaResource(
  result: ApprovalsListWithMetaDto,
): ApprovalsListResource {
  return {
    items: result.rows.map(toApprovalResource),
    meta: result.meta,
  };
}
