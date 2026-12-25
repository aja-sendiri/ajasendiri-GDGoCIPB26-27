import type { SQL } from 'bun';
import { z } from 'zod';
import { AppException } from '../exceptions/app-exception.js';
import { nullableTimestampSchema, timestampSchema } from '../lib/db-helpers.js';
import type {
  AgentRunJobPayload,
  EnqueueJobOptions,
  EnqueueSyncGmailResult,
  ExecuteApprovedActionJobPayload,
  FailJobResult,
  JobQueue,
  JobRecord,
  JobType,
  SendEmailJobPayload,
  SqlQueryExecutor,
  SyncGmailJobPayload,
} from './job-queue.dto.js';
import { enqueueSyncGmailForExecutor } from './sync-gmail-enqueue.js';

const DEFAULT_MAX_ATTEMPTS = 3;
const MIN_MAX_ATTEMPTS = 1;
const MAX_MAX_ATTEMPTS = 10;
const DEFAULT_ERROR_MAX_LENGTH = 300;
const BACKOFF_BASE_MS = 5_000;
const BACKOFF_MAX_MS = 300_000;

const JOB_COLUMNS =
  'id, job_type, workspace_id, payload, idempotency_key, status, attempts, max_attempts, run_after, locked_at, locked_until, worker_id, last_error, created_at, updated_at';

const RETURNING_JOB_COLUMNS =
  'jq.id, jq.job_type, jq.workspace_id, jq.payload, jq.idempotency_key, jq.status, jq.attempts, jq.max_attempts, jq.run_after, jq.locked_at, jq.locked_until, jq.worker_id, jq.last_error, jq.created_at, jq.updated_at';

const jobRowSchema = z.object({
  id: z.string(),
  job_type: z.enum(['agent_run', 'execute_approved_action', 'send_email', 'sync_gmail']),
  workspace_id: z.string().nullable().default(null),
  payload: z.record(z.string(), z.unknown()).default({}),
  idempotency_key: z.string(),
  status: z.enum(['queued', 'running', 'retrying', 'completed', 'dead']),
  attempts: z.number().int().nonnegative(),
  max_attempts: z.number().int().positive(),
  run_after: timestampSchema,
  locked_at: nullableTimestampSchema,
  locked_until: nullableTimestampSchema,
  worker_id: z.string().nullable(),
  last_error: z.string().nullable(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

const failJobRowSchema = z.object({
  status: z.enum(['retrying', 'dead']),
  run_after: nullableTimestampSchema,
  last_error: z.string(),
});

function parseJobRow(raw: unknown): JobRecord {
  const parsed = jobRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Database row for job_queue failed validation.');
  }
  return parsed.data;
}

function clampMaxAttempts(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return DEFAULT_MAX_ATTEMPTS;
  }
  return Math.min(Math.max(MIN_MAX_ATTEMPTS, Math.trunc(value)), MAX_MAX_ATTEMPTS);
}

export function sanitizeJobError(
  error: unknown,
  maxLength = DEFAULT_ERROR_MAX_LENGTH,
): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Job execution failed.';

  const firstLine = raw.split(/\r?\n/, 1)[0] ?? '';
  const scrubbed = firstLine
    .replace(/\b(?:https?|postgres(?:ql)?):\/\/\S+/gi, '[url]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\bBasic\s+\S+/gi, 'Basic [redacted]')
    .replace(/\b(x-goog-api-key|x-api-key)\s*[:=]\s*\S+/gi, '$1: [redacted]')
    .replace(/\b(api_key|password|token)\s*=\s*\S+/gi, '$1=[redacted]')
    .replace(/\b(?:sk|gsk|pk|rk)[-_][A-Za-z0-9_-]{8,}\b/g, '[redacted]')
    .replace(/\bAIza[A-Za-z0-9_-]{12,}\b/g, '[redacted]')
    .replace(/\beyJ[A-Za-z0-9_.-]{10,}\b/g, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim();

  if (scrubbed === '') {
    return 'Job execution failed.';
  }

  const safeLimit = Math.max(16, Math.trunc(maxLength));
  if (scrubbed.length <= safeLimit) {
    return scrubbed;
  }

  return `${scrubbed.slice(0, safeLimit - 3)}...`;
}

export function computeBackoffDelayMs(
  attempts: number,
  baseMs = BACKOFF_BASE_MS,
  maxMs = BACKOFF_MAX_MS,
): number {
  const safeAttempts = Math.max(1, Math.trunc(attempts));
  return Math.min(maxMs, baseMs * 2 ** (safeAttempts - 1));
}

export function createBunSqlExecutor(sql: SQL): SqlQueryExecutor {
  return {
    async query(text: string, values: readonly unknown[] = []): Promise<readonly unknown[]> {
      const result: unknown = await sql.unsafe(text, [...values]);
      if (!Array.isArray(result)) {
        return [];
      }
      return result;
    },
  };
}

export function createPostgresJobQueue(executor: SqlQueryExecutor): JobQueue {
  async function enqueueJob(
    jobType: JobType,
    workspaceId: string | null,
    owner: { readonly userId: string; readonly refId: string },
    payload: Record<string, unknown>,
    idempotencyKey: string,
    options?: EnqueueJobOptions,
  ): Promise<JobRecord> {
    const target = options?.tx ?? executor;
    const maxAttempts = clampMaxAttempts(options?.maxAttempts);
    const runAfterIso = (options?.runAfter ?? new Date()).toISOString();
    const serializedPayload = JSON.stringify(payload);

    const inserted = await target.query(
      `insert into public.job_queue (job_type, workspace_id, payload, idempotency_key, status, attempts, max_attempts, run_after, user_id, ref_id)
       values ($1, $2, $3::jsonb, $4, 'queued', 0, $5, $6::timestamptz, $7, $8)
       on conflict (idempotency_key) do nothing
       returning ${JOB_COLUMNS}`,
      [
        jobType,
        workspaceId,
        serializedPayload,
        idempotencyKey,
        maxAttempts,
        runAfterIso,
        owner.userId,
        owner.refId,
      ],
    );

    if (inserted[0] !== undefined) {
      return parseJobRow(inserted[0]);
    }

    const existing = await target.query(
      `select ${JOB_COLUMNS} from public.job_queue where idempotency_key = $1 limit 1`,
      [idempotencyKey],
    );

    if (existing[0] === undefined) {
      throw new AppException(500, 'Failed to enqueue or retrieve idempotent job.');
    }

    return parseJobRow(existing[0]);
  }

  return {
    async enqueueAgentRun(
      payload: AgentRunJobPayload,
      options?: EnqueueJobOptions,
    ): Promise<JobRecord> {
      const idempotencyKey = options?.idempotencyKey ?? `agent_run:${payload.run_id}`;
      return enqueueJob(
        'agent_run',
        payload.workspace_id,
        { userId: payload.user_id, refId: payload.run_id },
        {
          run_id: payload.run_id,
          conversation_id: payload.conversation_id,
          user_id: payload.user_id,
          workspace_id: payload.workspace_id,
          trigger_message_id: payload.trigger_message_id,
        },
        idempotencyKey,
        options,
      );
    },

    async enqueueApprovedAction(
      payload: ExecuteApprovedActionJobPayload,
      options?: EnqueueJobOptions,
    ): Promise<JobRecord> {
      const idempotencyKey = options?.idempotencyKey ?? `exec:${payload.draft_id}`;
      return enqueueJob(
        'execute_approved_action',
        payload.workspace_id,
        { userId: payload.user_id, refId: payload.draft_id },
        {
          draft_id: payload.draft_id,
          user_id: payload.user_id,
          workspace_id: payload.workspace_id,
        },
        idempotencyKey,
        options,
      );
    },

    async enqueueSendEmail(payload: SendEmailJobPayload): Promise<JobRecord> {
      const audience = payload.notification_id === undefined ? 'contact' : 'owner';
      return enqueueJob(
        'send_email',
        payload.workspace_id,
        { userId: payload.user_id, refId: payload.draft_id },
        { ...payload },
        `email:${audience}:${payload.draft_id}`,
      );
    },

    enqueueSyncGmail(payload: SyncGmailJobPayload): Promise<EnqueueSyncGmailResult> {
      return enqueueSyncGmailForExecutor(
        executor,
        JOB_COLUMNS,
        DEFAULT_MAX_ATTEMPTS,
        parseJobRow,
        payload,
      );
    },

    async updateProgress(jobId: string, workerId: string, progress: number): Promise<void> {
      await executor.query(
        `update public.job_queue
         set progress = $3
         where id = $1
           and status = 'running'
           and worker_id = $2`,
        [jobId, workerId, progress],
      );
    },

    async claimNextJob(workerId: string, leaseSeconds: number): Promise<JobRecord | null> {
      const safeLeaseSeconds = Math.max(15, Math.trunc(leaseSeconds));
      const rows = await executor.query(
        `with candidate as (
           select id
           from public.job_queue
           where status in ('queued', 'retrying')
             and run_after <= now()
           order by run_after asc, created_at asc
           limit 1
           for update skip locked
         )
         update public.job_queue as jq
         set status = 'running',
             attempts = jq.attempts + 1,
             locked_at = now(),
             locked_until = now() + ($2::integer * interval '1 second'),
             worker_id = $1
         from candidate
         where jq.id = candidate.id
         returning ${RETURNING_JOB_COLUMNS}`,
        [workerId, safeLeaseSeconds],
      );

      if (rows[0] === undefined) {
        return null;
      }

      return parseJobRow(rows[0]);
    },

    async completeJob(jobId: string, workerId: string): Promise<boolean> {
      const rows = await executor.query(
        `update public.job_queue
         set status = 'completed',
             progress = 100,
             locked_at = null,
             locked_until = null,
             worker_id = null
         where id = $1
           and status = 'running'
           and worker_id = $2
         returning id`,
        [jobId, workerId],
      );

      return rows.length > 0;
    },

    async failJob(
      jobId: string,
      workerId: string,
      error: unknown,
    ): Promise<FailJobResult | null> {
      const sanitizedError = sanitizeJobError(error);
      const rows = await executor.query(
        `update public.job_queue
         set status = case when attempts >= max_attempts then 'dead' else 'retrying' end,
             run_after = case
               when attempts >= max_attempts then run_after
               else now() + (least(300, 5 * power(2, greatest(0, attempts - 1)))::integer * interval '1 second')
             end,
             locked_at = null,
             locked_until = null,
             worker_id = null,
             last_error = $3
         where id = $1
           and status = 'running'
           and worker_id = $2
         returning status, run_after, last_error`,
        [jobId, workerId, sanitizedError],
      );

      if (rows[0] === undefined) {
        return null;
      }

      const parsed = failJobRowSchema.safeParse(rows[0]);
      if (!parsed.success) {
        throw new AppException(500, 'Database row for failed job update failed validation.');
      }

      return {
        status: parsed.data.status,
        runAfter: parsed.data.status === 'dead' ? null : parsed.data.run_after,
        lastError: parsed.data.last_error,
      };
    },

    async reclaimExpiredLeases(): Promise<number> {
      const rows = await executor.query(
        `update public.job_queue
         set status = case when attempts >= max_attempts then 'dead' else 'retrying' end,
             run_after = case when attempts >= max_attempts then run_after else now() end,
             locked_at = null,
             locked_until = null,
             worker_id = null,
             last_error = coalesce(last_error, 'Worker lease expired before completion.')
         where status = 'running'
           and locked_until is not null
           and locked_until <= now()
         returning id`,
      );

      return rows.length;
    },

    async renewLease(jobId: string, workerId: string, leaseSeconds: number): Promise<boolean> {
      const safeLeaseSeconds = Math.max(15, Math.trunc(leaseSeconds));
      const rows = await executor.query(
        `update public.job_queue
         set locked_until = now() + ($3::integer * interval '1 second')
         where id = $1
           and status = 'running'
           and worker_id = $2
         returning id`,
        [jobId, workerId, safeLeaseSeconds],
      );

      return rows.length > 0;
    },
  };
}
