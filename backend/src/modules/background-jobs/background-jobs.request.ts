import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type { ListBackgroundJobsQueryDto } from './background-jobs.dto.js';

const listBackgroundJobsQuerySchema = z.object({
  status: z
    .enum(['queued', 'active', 'completed', 'failed'], {
      message: 'Query "status" must be one of queued, active, completed, failed',
    })
    .optional(),
  limit: z.coerce
    .number('Query "limit" must be a number')
    .int('Query "limit" must be an integer')
    .min(1, 'Query "limit" must be at least 1')
    .max(100, 'Query "limit" must be at most 100')
    .default(20),
});

function emptyToUndefined(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === '' ? undefined : value.trim();
}

export function parseListBackgroundJobsRequest(c: Context): ListBackgroundJobsQueryDto {
  const parsed = listBackgroundJobsQuerySchema.safeParse({
    status: emptyToUndefined(c.req.query('status')),
    limit: emptyToUndefined(c.req.query('limit')),
  });
  if (!parsed.success) {
    throw new AppException(400, parsed.error.issues[0]?.message ?? 'Validation failed');
  }
  return parsed.data;
}
