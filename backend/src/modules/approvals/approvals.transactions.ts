import { AppException } from '../../exceptions/app-exception.js';
import type { JobQueue, SqlQueryExecutor } from '../../jobs/job-queue.dto.js';
import { getJobQueue, getJobSqlClient } from '../../jobs/job-queue.js';
import { createBunSqlExecutor } from '../../jobs/postgres-job-queue.js';
import type {
  ActionDraftRowDto,
  ApprovalPermissionScope,
  AuditLogInputDto,
} from './approvals.dto.js';
import { ACTION_DRAFT_COLUMNS, parseActionDraftRow } from './approvals.mapper.js';

export function buildRetryJobIdempotencyKey(draftId: string, retryCount: number): string {
  return `exec:${draftId}:retry:${retryCount}`;
}

export async function decideApprovalInTransaction(
  txExecutor: SqlQueryExecutor,
  id: string,
  nextStatus: 'approved' | 'rejected',
  reviewedAt: string,
  userId: string,
  workspaceId: string,
  auditEntry: AuditLogInputDto,
  jobQueue: JobQueue,
  rejectionReason: string | null = null,
  permissionScope?: ApprovalPermissionScope,
): Promise<ActionDraftRowDto | null> {
  const persistedReason = nextStatus === 'rejected' ? rejectionReason : null;
  const updatedRows = await txExecutor.query(
    `update public.action_drafts
     set status = $1,
         reviewed_at = $2::timestamptz,
         rejection_reason = $6
     where id = $3
       and user_id = $4
       and workspace_id = $5
       and status = 'pending_review'
     returning ${ACTION_DRAFT_COLUMNS}`,
    [nextStatus, reviewedAt, id, userId, workspaceId, persistedReason],
  );

  if (updatedRows[0] === undefined) {
    return null;
  }

  const updated = parseActionDraftRow(updatedRows[0]);

  if (
    nextStatus === 'approved' &&
    permissionScope === 'session' &&
    (updated.session_id === undefined || updated.session_id === null)
  ) {
    throw new AppException(
      400,
      'Izin sesi tidak dapat disimpan karena draf tidak terhubung ke percakapan.',
    );
  }

  await txExecutor.query(
    `insert into public.audit_logs (user_id, workspace_id, entity_type, entity_id, event, metadata)
     values ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      auditEntry.user_id,
      auditEntry.workspace_id,
      auditEntry.entity_type,
      auditEntry.entity_id,
      auditEntry.event,
      JSON.stringify(auditEntry.metadata),
    ],
  );

  if (nextStatus === 'approved') {
    if (
      permissionScope === 'session' &&
      updated.session_id !== undefined &&
      updated.session_id !== null
    ) {
      await txExecutor.query(
        `insert into public.chat_session_policies (user_id, workspace_id, conversation_id, action_type)
         values ($1, $2, $3, $4)
         on conflict (conversation_id, action_type) do nothing`,
        [updated.user_id, updated.workspace_id, updated.session_id, updated.action_type],
      );
    } else if (permissionScope === 'always') {
      await txExecutor.query(
        `insert into public.workspace_action_policies (user_id, workspace_id, action_type, allow_mode)
         values ($1, $2, $3, 'always')
         on conflict (workspace_id, action_type) do update set updated_at = now()`,
        [updated.user_id, updated.workspace_id, updated.action_type],
      );
    }

    await jobQueue.enqueueApprovedAction(
      {
        draft_id: updated.id,
        user_id: updated.user_id,
        workspace_id: updated.workspace_id,
      },
      {
        tx: txExecutor,
        idempotencyKey: `exec:${updated.id}`,
      },
    );
  }

  return updated;
}

export async function decideApprovalWithOutbox(
  id: string,
  nextStatus: 'approved' | 'rejected',
  reviewedAt: string,
  userId: string,
  workspaceId: string,
  auditEntry: AuditLogInputDto,
  jobQueue?: JobQueue,
  rejectionReason: string | null = null,
  permissionScope?: ApprovalPermissionScope,
): Promise<ActionDraftRowDto | null> {
  const sql = getJobSqlClient();
  const queue = jobQueue ?? getJobQueue();

  return sql.begin(async (tx) => {
    const txExecutor = createBunSqlExecutor(tx);
    return decideApprovalInTransaction(
      txExecutor,
      id,
      nextStatus,
      reviewedAt,
      userId,
      workspaceId,
      auditEntry,
      queue,
      rejectionReason,
      permissionScope,
    );
  });
}

export async function retryFailedApprovalWithOutbox(
  id: string,
  reviewedAt: string,
  userId: string,
  workspaceId: string,
  jobQueue?: JobQueue,
): Promise<ActionDraftRowDto | null> {
  const sql = getJobSqlClient();
  const queue = jobQueue ?? getJobQueue();

  return sql.begin(async (tx) => {
    const txExecutor = createBunSqlExecutor(tx);
    const updatedRows = await txExecutor.query(
      `update public.action_drafts
       set status = 'approved',
           execution_error = null,
           retry_count = retry_count + 1,
           reviewed_at = $2::timestamptz,
           updated_at = now()
       where id = $1
         and user_id = $3
         and workspace_id = $4
         and status = 'failed'
       returning ${ACTION_DRAFT_COLUMNS}`,
      [id, reviewedAt, userId, workspaceId],
    );

    if (updatedRows[0] === undefined) {
      return null;
    }

    const updated = parseActionDraftRow(updatedRows[0]);
    const retryCount = updated.retry_count ?? 1;

    await txExecutor.query(
      `insert into public.audit_logs (user_id, workspace_id, entity_type, entity_id, event, metadata)
       values ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        userId,
        workspaceId,
        'action_draft',
        updated.id,
        'approval_retried',
        JSON.stringify({
          retry_count: retryCount,
          previous_status: 'failed',
          new_status: 'approved',
          reviewed_at: reviewedAt,
        }),
      ],
    );

    await queue.enqueueApprovedAction(
      {
        draft_id: updated.id,
        user_id: updated.user_id,
        workspace_id: updated.workspace_id,
      },
      {
        tx: txExecutor,
        idempotencyKey: buildRetryJobIdempotencyKey(updated.id, retryCount),
      },
    );

    return updated;
  });
}
