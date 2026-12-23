import type { JobStatus } from '../../jobs/job-queue.dto.js';
import type { BackgroundJobRowDto, BackgroundJobStatus } from './background-jobs.dto.js';

export interface BackgroundJobResource {
  readonly id: string;
  readonly job_type: BackgroundJobRowDto['job_type'];
  readonly ref_id: string | null;
  readonly status: BackgroundJobStatus;
  readonly progress: number;
  readonly attempts: number;
  readonly max_attempts: number;
  readonly error_message: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface BackgroundJobsListResource {
  readonly items: BackgroundJobResource[];
}

const PUBLIC_STATUS: Record<JobStatus, BackgroundJobStatus> = {
  queued: 'queued',
  retrying: 'queued',
  running: 'active',
  completed: 'completed',
  dead: 'failed',
};

export function toBackgroundJobResource(row: BackgroundJobRowDto): BackgroundJobResource {
  const status = PUBLIC_STATUS[row.status];
  return {
    id: row.id,
    job_type: row.job_type,
    ref_id: row.ref_id,
    status,
    progress: row.progress,
    attempts: row.attempts,
    max_attempts: row.max_attempts,
    error_message: status === 'failed' ? row.last_error : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function toBackgroundJobsListResource(rows: BackgroundJobRowDto[]): BackgroundJobsListResource {
  return { items: rows.map(toBackgroundJobResource) };
}
