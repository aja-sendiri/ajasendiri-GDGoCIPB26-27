import { z } from 'zod';
import type {
  ActionDraftRowDto,
  ApprovalActionType,
  ApprovalDetailItemDto,
  ApprovalStatus,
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
}

export interface ApprovalsListResource {
  readonly items: ActionDraftResource[];
}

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

export function toApprovalResource(row: ActionDraftRowDto): ActionDraftResource {
  const totalAmount = parseNumeric(row.total_amount);
  const { actionLabel, details } = extractPayloadPresentation(row, totalAmount);

  return {
    id: row.id,
    action_type: row.action_type,
    action_label: actionLabel,
    title: row.title,
    summary: row.summary,
    confidence_score: clampConfidence(row.confidence_score),
    total_amount: totalAmount,
    details,
    status: row.status,
    duplicate_warning: row.duplicate_warning,
    created_at: row.created_at,
  };
}

export function toApprovalsListResource(
  rows: readonly ActionDraftRowDto[],
): ApprovalsListResource {
  return {
    items: rows.map(toApprovalResource),
  };
}
