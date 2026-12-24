import { AppException } from '../../exceptions/app-exception.js';
import type { JobQueue } from '../../jobs/job-queue.dto.js';
import type {
  ActionDraftRowDto,
  ApprovalDecisionDto,
  ApprovalsListWithMetaDto,
  ApprovalsRepository,
  AuditLogInputDto,
  CreateApprovalDto,
  ListApprovalsQueryDto,
} from './approvals.dto.js';
import {
  computeStatusCounts,
  filterApprovalRowsInMemory,
  resolvePagination,
} from './approvals.queries.js';
import { supabaseApprovalsRepository } from './approvals.repository.js';

export { supabaseApprovalsRepository } from './approvals.repository.js';

export async function listApprovals(
  query: ListApprovalsQueryDto,
  userId: string,
  workspaceId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<ActionDraftRowDto[]> {
  return repo.list(query, userId, workspaceId);
}

export async function listApprovalsWithMeta(
  query: ListApprovalsQueryDto,
  userId: string,
  workspaceId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<ApprovalsListWithMetaDto> {
  if (repo.listWithMeta !== undefined) {
    return repo.listWithMeta(query, userId, workspaceId);
  }

  const { limit, offset } = resolvePagination(query);
  const allRows = await repo.list({}, userId, workspaceId);
  const counts =
    repo.countByStatus !== undefined
      ? await repo.countByStatus(userId, workspaceId)
      : computeStatusCounts(allRows);
  const filtered = filterApprovalRowsInMemory(allRows, query);
  const paged = filtered.slice(offset, offset + limit);

  return {
    rows: paged,
    meta: {
      total: filtered.length,
      limit,
      offset,
      counts,
    },
  };
}

export async function findApprovalById(
  id: string,
  userId: string,
  workspaceId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<ActionDraftRowDto> {
  const row = await repo.findById(id, userId, workspaceId);
  if (row === null) {
    throw new AppException(404, 'Approval draft not found');
  }
  return row;
}

export async function createApproval(
  input: CreateApprovalDto,
  userId: string,
  workspaceId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<ActionDraftRowDto> {
  if (
    input.contact_id !== undefined &&
    input.contact_id !== null &&
    repo.contactExists !== undefined
  ) {
    const owned = await repo.contactExists(input.contact_id, userId, workspaceId);
    if (!owned) {
      throw new AppException(404, 'Kontak tidak ditemukan pada workspace aktif.');
    }
  }

  if (
    input.context_file_id !== undefined &&
    input.context_file_id !== null &&
    repo.contextFileExists !== undefined
  ) {
    const owned = await repo.contextFileExists(input.context_file_id, userId, workspaceId);
    if (!owned) {
      throw new AppException(404, 'Berkas konteks tidak ditemukan pada workspace aktif.');
    }
  }

  return repo.create(input, userId, workspaceId);
}

export async function decideApproval(
  id: string,
  input: ApprovalDecisionDto,
  userId: string,
  workspaceId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
  jobQueue?: JobQueue,
): Promise<ActionDraftRowDto> {
  const nextStatus: 'approved' | 'rejected' =
    input.decision === 'approve' ? 'approved' : 'rejected';
  const reviewedAt = new Date().toISOString();
  const rawNote = input.decision_note?.trim() ?? '';
  const decisionNote = rawNote === '' ? null : rawNote;
  const rejectionReason = nextStatus === 'rejected' ? decisionNote : null;
  const permissionScope =
    nextStatus === 'approved' ? input.permission_scope : undefined;
  const auditEntry: AuditLogInputDto = {
    user_id: userId,
    workspace_id: workspaceId,
    entity_type: 'action_draft',
    entity_id: id,
    event: `approval_${nextStatus}`,
    metadata: {
      decision: input.decision,
      previous_status: 'pending_review',
      next_status: nextStatus,
      reviewed_at: reviewedAt,
      ...(decisionNote !== null ? { decision_note: decisionNote } : {}),
      ...(permissionScope !== undefined ? { permission_scope: permissionScope } : {}),
    },
  };

  const updated = await repo.decideWithOutbox(
    id,
    nextStatus,
    reviewedAt,
    userId,
    workspaceId,
    auditEntry,
    jobQueue,
    rejectionReason,
    permissionScope,
  );
  if (updated === null) {
    const existing = await repo.findById(id, userId, workspaceId);
    if (existing === null) {
      throw new AppException(404, 'Approval draft not found');
    }
    throw new AppException(
      409,
      `Approval draft cannot be decided from status "${existing.status}"`,
    );
  }

  return updated;
}

export async function retryFailedApproval(
  id: string,
  userId: string,
  workspaceId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
  jobQueue?: JobQueue,
): Promise<ActionDraftRowDto> {
  if (repo.retryFailedWithOutbox === undefined) {
    throw new AppException(500, 'Retry operation is not configured');
  }

  const reviewedAt = new Date().toISOString();
  const updated = await repo.retryFailedWithOutbox(
    id,
    reviewedAt,
    userId,
    workspaceId,
    jobQueue,
  );
  if (updated === null) {
    const existing = await repo.findById(id, userId, workspaceId);
    if (existing === null) {
      throw new AppException(404, 'Approval draft not found');
    }
    throw new AppException(
      409,
      `Approval draft cannot be retried from status "${existing.status}"`,
    );
  }

  return updated;
}

export async function deleteApproval(
  id: string,
  userId: string,
  workspaceId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<void> {
  const deleted = await repo.deleteById(id, userId, workspaceId);
  if (!deleted) {
    throw new AppException(404, 'Approval draft not found');
  }
}
