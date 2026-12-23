import type { JobQueue } from '../../jobs/job-queue.dto.js';
import { getJobQueue, getJobSqlClient } from '../../jobs/job-queue.js';
import { createBunSqlExecutor } from '../../jobs/postgres-job-queue.js';
import type { ActionDraftRowDto, AuditLogInputDto } from './approvals.dto.js';
import { ACTION_DRAFT_COLUMNS, parseActionDraftRow } from './approvals.mapper.js';

export async function decideApprovalWithOutbox(
  id: string,
  nextStatus: 'approved' | 'rejected',
  reviewedAt: string,
  userId: string,
  workspaceId: string,
  auditEntry: AuditLogInputDto,
  jobQueue?: JobQueue,
  rejectionReason: string | null = null,
): Promise<ActionDraftRowDto | null> {
  const sql = getJobSqlClient();
  const queue = jobQueue ?? getJobQueue();
  const persistedReason = nextStatus === 'rejected' ? rejectionReason : null;

  return sql.begin(async (tx) => {
    const txExecutor = createBunSqlExecutor(tx);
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
      await queue.enqueueApprovedAction(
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
  });
}
