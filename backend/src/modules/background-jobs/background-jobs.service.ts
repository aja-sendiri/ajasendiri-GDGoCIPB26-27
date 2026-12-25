import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type { JobStatus } from '../../jobs/job-queue.dto.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  BackgroundJobRowDto,
  BackgroundJobStatus,
  BackgroundJobsRepository,
  ListBackgroundJobsQueryDto,
} from './background-jobs.dto.js';

const BACKGROUND_JOB_COLUMNS =
  'id, job_type, ref_id, status, progress, attempts, max_attempts, last_error, created_at, updated_at';

const DB_STATUSES: Record<BackgroundJobStatus, JobStatus[]> = {
  queued: ['queued', 'retrying'],
  active: ['running'],
  completed: ['completed'],
  failed: ['dead'],
};

const backgroundJobRowsSchema = z.array(
  z.object({
    id: z.string(),
    job_type: z.enum(['agent_run', 'execute_approved_action', 'send_email', 'sync_gmail']),
    ref_id: z.string().nullable(),
    status: z.enum(['queued', 'running', 'retrying', 'completed', 'dead']),
    progress: z.number().int().min(0).max(100),
    attempts: z.number().int().nonnegative(),
    max_attempts: z.number().int().positive(),
    last_error: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  }),
);

function failQuery(action: string, message: string): never {
  console.error(`Failed to ${action}:`, message);
  throw new AppException(500, 'Terjadi kesalahan pada server. Silakan coba lagi.');
}

export const supabaseBackgroundJobsRepository: BackgroundJobsRepository = {
  async list(query, userId, workspaceId) {
    let builder = getSupabaseAdmin()
      .from('job_queue')
      .select(BACKGROUND_JOB_COLUMNS)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(query.limit);

    if (query.status !== undefined) {
      builder = builder.in('status', DB_STATUSES[query.status]);
    }

    const { data, error } = await builder;
    if (error !== null) failQuery('list background jobs', error.message);

    const parsed = backgroundJobRowsSchema.safeParse(data ?? []);
    if (!parsed.success) {
      throw new AppException(500, 'Database rows for job_queue failed validation');
    }
    return parsed.data;
  },
};

export async function listBackgroundJobs(
  query: ListBackgroundJobsQueryDto,
  userId: string,
  workspaceId: string,
  repo: BackgroundJobsRepository = supabaseBackgroundJobsRepository,
): Promise<BackgroundJobRowDto[]> {
  return repo.list(query, userId, workspaceId);
}
