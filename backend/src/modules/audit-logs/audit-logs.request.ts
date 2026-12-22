import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type { ListAuditLogsQueryDto } from './audit-logs.dto.js';

const listAuditLogsQuerySchema = z.object({
  entity_type: z
    .string()
    .regex(/^[a-z_]{1,50}$/, 'Query "entity_type" must be lowercase letters or underscores')
    .optional(),
  limit: z.coerce
    .number('Query "limit" must be a number')
    .int('Query "limit" must be an integer')
    .min(1, 'Query "limit" must be at least 1')
    .max(100, 'Query "limit" must be at most 100')
    .default(50),
});

function emptyToUndefined(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === '' ? undefined : value.trim();
}

export function parseListAuditLogsRequest(c: Context): ListAuditLogsQueryDto {
  const parsed = listAuditLogsQuerySchema.safeParse({
    entity_type: emptyToUndefined(c.req.query('entity_type')),
    limit: emptyToUndefined(c.req.query('limit')),
  });
  if (!parsed.success) {
    throw new AppException(400, parsed.error.issues[0]?.message ?? 'Validation failed');
  }
  return parsed.data;
}
