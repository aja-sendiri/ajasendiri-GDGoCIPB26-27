import type { JobQueue } from '../../jobs/job-queue.dto.js';

export type ApprovalStatus =
  | 'pending_review'
  | 'approved'
  | 'executing'
  | 'rejected'
  | 'executed'
  | 'failed';

export type ApprovalActionType =
  | 'record_purchase'
  | 'record_sale'
  | 'stock_adjustment'
  | 'purchase_order_draft'
  | 'invoice_draft'
  | 'followup_message';

export type ApprovalDecisionType = 'approve' | 'reject';

export interface ApprovalDetailItemDto {
  readonly label: string;
  readonly value: string;
  readonly mono?: boolean | undefined;
  readonly fullWidth?: boolean | undefined;
}

export interface ApprovalIdParamDto {
  readonly id: string;
}

export interface ListApprovalsQueryDto {
  readonly status?: ApprovalStatus | undefined;
}

export interface CreateApprovalDto {
  readonly action_type: ApprovalActionType;
  readonly title: string;
  readonly summary: string | null;
  readonly payload: Record<string, unknown>;
  readonly confidence_score: number | null;
  readonly total_amount: number | null;
  readonly idempotency_key: string;
  readonly duplicate_warning: string | null;
  readonly contact_id?: string | null | undefined;
  readonly context_file_id?: string | null | undefined;
  readonly session_id?: string | null | undefined;
  readonly message_id?: string | null | undefined;
  readonly agent_run_id?: string | null | undefined;
}

export interface ApprovalDecisionDto {
  readonly decision: ApprovalDecisionType;
}

export interface ActionDraftRowDto {
  readonly id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly action_type: ApprovalActionType;
  readonly title: string;
  readonly summary: string | null;
  readonly payload: Record<string, unknown>;
  readonly confidence_score: number | string | null;
  readonly total_amount: number | string | null;
  readonly status: ApprovalStatus;
  readonly idempotency_key: string;
  readonly duplicate_warning: string | null;
  readonly reviewed_at: string | null;
  readonly executed_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly rejection_reason?: string | null | undefined;
  readonly execution_error?: string | null | undefined;
  readonly retry_count?: number | undefined;
  readonly contact_id?: string | null | undefined;
  readonly context_file_id?: string | null | undefined;
  readonly session_id?: string | null | undefined;
  readonly message_id?: string | null | undefined;
  readonly agent_run_id?: string | null | undefined;
}

export interface AuditLogInputDto {
  readonly user_id: string;
  readonly workspace_id: string;
  readonly entity_type: string;
  readonly entity_id: string;
  readonly event: string;
  readonly metadata: Record<string, unknown>;
}

export interface ApprovalsRepository {
  list(
    query: ListApprovalsQueryDto,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto[]>;
  findById(
    id: string,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto | null>;
  findByIdempotencyKey(
    idempotencyKey: string,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto | null>;
  contactExists?(
    contactId: string,
    userId: string,
    workspaceId: string,
  ): Promise<boolean>;
  contextFileExists?(
    contextFileId: string,
    userId: string,
    workspaceId: string,
  ): Promise<boolean>;
  create(
    input: CreateApprovalDto,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto>;
  transitionStatus(
    id: string,
    expectedStatus: ApprovalStatus,
    nextStatus: ApprovalStatus,
    reviewedAt: string,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto | null>;
  decideWithOutbox(
    id: string,
    nextStatus: 'approved' | 'rejected',
    reviewedAt: string,
    userId: string,
    workspaceId: string,
    auditEntry: AuditLogInputDto,
    jobQueue?: JobQueue,
  ): Promise<ActionDraftRowDto | null>;
  deleteById(id: string, userId: string, workspaceId: string): Promise<boolean>;
  recordAuditLog(entry: AuditLogInputDto): Promise<void>;
}
