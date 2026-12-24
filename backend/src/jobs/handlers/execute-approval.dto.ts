import type { ApprovalActionType, ApprovalStatus, AuditLogInputDto } from '../../modules/approvals/approvals.dto.js';

export interface ExecutableDraftRow {
  readonly id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly action_type: ApprovalActionType;
  readonly title: string;
  readonly summary: string | null;
  readonly payload: Record<string, unknown>;
  readonly total_amount: number | string | null;
  readonly contact_id: string | null;
  readonly status: ApprovalStatus;
}

export interface TransactionUpsertInput {
  readonly user_id: string;
  readonly workspace_id: string;
  readonly action_draft_id: string;
  readonly contact_id: string | null;
  readonly type: 'purchase' | 'sale' | 'adjustment';
  readonly reference_no: string | null;
  readonly total_amount: number;
  readonly status: 'draft' | 'unpaid' | 'paid' | 'cancelled';
  readonly items: readonly Record<string, unknown>[];
}

export interface StockMovementInsertInput {
  readonly user_id: string;
  readonly workspace_id: string;
  readonly product_id: string;
  readonly transaction_id: string | null;
  readonly delta_qty: number;
  readonly reason: string;
}

export interface NotificationInsertInput {
  readonly user_id: string;
  readonly workspace_id: string;
  readonly action_draft_id: string;
  readonly channel: 'in_app';
  readonly title: string;
  readonly body: string;
}

export interface ApprovalExecutorTx {
  claimApprovedDraft(
    draftId: string,
    userId: string,
    workspaceId: string,
  ): Promise<ExecutableDraftRow | null>;
  upsertTransaction(input: TransactionUpsertInput): Promise<{ readonly id: string }>;
  adjustProductStock(
    productId: string,
    userId: string,
    workspaceId: string,
    deltaQty: number,
  ): Promise<{ readonly id: string; readonly name: string; readonly stock_qty: number } | null>;
  getProductForUser(
    productId: string,
    userId: string,
    workspaceId: string,
  ): Promise<{ readonly id: string; readonly name: string; readonly stock_qty: number } | null>;
  insertStockMovement(input: StockMovementInsertInput): Promise<void>;
  markDraftExecuted(
    draftId: string,
    userId: string,
    workspaceId: string,
    executedAt: string,
  ): Promise<boolean>;
  insertAuditLog(entry: AuditLogInputDto): Promise<void>;
  insertNotification(input: NotificationInsertInput): Promise<void>;
  enqueueContactEmail(draft: ExecutableDraftRow): Promise<void>;
}

export interface ApprovalExecutorRepository {
  findDraft(
    draftId: string,
    userId: string,
    workspaceId: string,
  ): Promise<ExecutableDraftRow | null>;
  runInTransaction<T>(fn: (tx: ApprovalExecutorTx) => Promise<T>): Promise<T>;
  markDraftFailed(
    draftId: string,
    userId: string,
    workspaceId: string,
    sanitizedError: string,
    auditEntry: AuditLogInputDto,
    notification: NotificationInsertInput,
  ): Promise<boolean>;
}

export type ExecuteApprovalOutcome =
  | { readonly status: 'executed'; readonly draftId: string; readonly actionType: ApprovalActionType }
  | { readonly status: 'noop_already_executed'; readonly draftId: string }
  | { readonly status: 'failed'; readonly draftId: string; readonly reason: string }
  | { readonly status: 'skipped'; readonly draftId: string; readonly reason: string };

export class DomainExecutionError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'DomainExecutionError';
  }
}

export class DraftStateConflictError extends Error {
  public constructor(message = 'Status draf telah berubah sebelum eksekusi selesai.') {
    super(message);
    this.name = 'DraftStateConflictError';
  }
}
