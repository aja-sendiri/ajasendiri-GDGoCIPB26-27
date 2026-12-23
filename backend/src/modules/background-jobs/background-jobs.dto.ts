import type { JobStatus, JobType } from '../../jobs/job-queue.dto.js';

export type BackgroundJobStatus = 'queued' | 'active' | 'completed' | 'failed';

export interface ListBackgroundJobsQueryDto {
  readonly status?: BackgroundJobStatus | undefined;
  readonly limit: number;
}

export interface BackgroundJobRowDto {
  readonly id: string;
  readonly job_type: JobType;
  readonly ref_id: string | null;
  readonly status: JobStatus;
  readonly progress: number;
  readonly attempts: number;
  readonly max_attempts: number;
  readonly last_error: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface BackgroundJobsRepository {
  list(
    query: ListBackgroundJobsQueryDto,
    userId: string,
    workspaceId: string,
  ): Promise<BackgroundJobRowDto[]>;
}
