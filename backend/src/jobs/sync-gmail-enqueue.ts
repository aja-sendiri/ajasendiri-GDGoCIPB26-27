import { AppException } from '../exceptions/app-exception.js';
import type {
  EnqueueSyncGmailResult,
  JobRecord,
  SqlQueryExecutor,
  SyncGmailJobPayload,
} from './job-queue.dto.js';

export async function enqueueSyncGmailForExecutor(
  executor: SqlQueryExecutor,
  jobColumns: string,
  maxAttempts: number,
  parseJobRow: (raw: unknown) => JobRecord,
  payload: SyncGmailJobPayload,
): Promise<EnqueueSyncGmailResult> {
  const existingRows = await executor.query(
    `select ${jobColumns}
     from public.job_queue
     where user_id = $1
       and job_type = 'sync_gmail'
       and status in ('queued', 'running', 'retrying')
     order by created_at desc
     limit 1`,
    [payload.user_id],
  );
  if (existingRows[0] !== undefined) {
    return { job: parseJobRow(existingRows[0]), alreadyQueued: true };
  }

  const idempotencyKey = `sync_gmail:${payload.user_id}:${crypto.randomUUID()}`;
  const inserted = await executor.query(
    `insert into public.job_queue (job_type, workspace_id, payload, idempotency_key, status, attempts, max_attempts, run_after, user_id, ref_id)
     values ('sync_gmail', $1, $2::jsonb, $3, 'queued', 0, $4, now(), $5, $5)
     on conflict (user_id) where job_type = 'sync_gmail' and status in ('queued', 'running', 'retrying') do nothing
     returning ${jobColumns}`,
    [
      payload.workspace_id,
      JSON.stringify({ user_id: payload.user_id, workspace_id: payload.workspace_id }),
      idempotencyKey,
      maxAttempts,
      payload.user_id,
    ],
  );

  if (inserted[0] !== undefined) {
    return { job: parseJobRow(inserted[0]), alreadyQueued: false };
  }

  const racedRows = await executor.query(
    `select ${jobColumns}
     from public.job_queue
     where user_id = $1
       and job_type = 'sync_gmail'
       and status in ('queued', 'running', 'retrying')
     order by created_at desc
     limit 1`,
    [payload.user_id],
  );
  if (racedRows[0] === undefined) {
    throw new AppException(500, 'Failed to enqueue or retrieve sync_gmail job.');
  }
  return { job: parseJobRow(racedRows[0]), alreadyQueued: true };
}
