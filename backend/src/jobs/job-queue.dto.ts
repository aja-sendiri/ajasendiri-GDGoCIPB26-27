export type JobType = 'agent_run' | 'execute_approved_action' | 'send_email' | 'sync_gmail';

export type JobStatus = 'queued' | 'running' | 'retrying' | 'completed' | 'dead';

export interface AgentRunJobPayload {
  readonly run_id: string;
  readonly conversation_id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly trigger_message_id: string;
}

export interface ExecuteApprovedActionJobPayload {
  readonly draft_id: string;
  readonly user_id: string;
  readonly workspace_id: string;
}

export interface SendEmailJobPayload {
  readonly draft_id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly notification_id?: string | undefined;
}

export interface SyncGmailJobPayload {
  readonly user_id: string;
  readonly workspace_id: string | null;
}

export interface EnqueueSyncGmailResult {
  readonly job: JobRecord;
  readonly alreadyQueued: boolean;
}

export interface JobRecord {
  readonly id: string;
  readonly job_type: JobType;
  readonly workspace_id: string | null;
  readonly payload: Record<string, unknown>;
  readonly idempotency_key: string;
  readonly status: JobStatus;
  readonly attempts: number;
  readonly max_attempts: number;
  readonly run_after: string;
  readonly locked_at: string | null;
  readonly locked_until: string | null;
  readonly worker_id: string | null;
  readonly last_error: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface SqlQueryExecutor {
  query(text: string, values?: readonly unknown[]): Promise<readonly unknown[]>;
}

export interface EnqueueJobOptions {
  readonly idempotencyKey?: string | undefined;
  readonly maxAttempts?: number | undefined;
  readonly runAfter?: Date | undefined;
  readonly tx?: SqlQueryExecutor | undefined;
}

export interface FailJobResult {
  readonly status: 'retrying' | 'dead';
  readonly runAfter: string | null;
  readonly lastError: string;
}

export interface JobQueue {
  enqueueAgentRun(
    payload: AgentRunJobPayload,
    options?: EnqueueJobOptions,
  ): Promise<JobRecord>;
  enqueueApprovedAction(
    payload: ExecuteApprovedActionJobPayload,
    options?: EnqueueJobOptions,
  ): Promise<JobRecord>;
  enqueueSendEmail(payload: SendEmailJobPayload): Promise<JobRecord>;
  enqueueSyncGmail?(payload: SyncGmailJobPayload): Promise<EnqueueSyncGmailResult>;
  updateProgress(jobId: string, workerId: string, progress: number): Promise<void>;
  claimNextJob(workerId: string, leaseSeconds: number): Promise<JobRecord | null>;
  completeJob(jobId: string, workerId: string): Promise<boolean>;
  failJob(jobId: string, workerId: string, error: unknown): Promise<FailJobResult | null>;
  reclaimExpiredLeases(): Promise<number>;
  renewLease(jobId: string, workerId: string, leaseSeconds: number): Promise<boolean>;
}
