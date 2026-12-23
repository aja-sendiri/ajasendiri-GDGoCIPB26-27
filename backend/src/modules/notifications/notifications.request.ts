import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type { ListNotificationsQueryDto, NotificationIdParamDto } from './notifications.dto.js';

export const notificationChannelSchema = z.enum(['in_app', 'email', 'both']);

const listNotificationsQuerySchema = z.object({
  is_read: z
    .enum(['true', 'false'], 'Query "is_read" must be "true" or "false"')
    .transform((value) => value === 'true')
    .optional(),
  limit: z.coerce
    .number('Query "limit" must be a number')
    .int('Query "limit" must be an integer')
    .min(1, 'Query "limit" must be at least 1')
    .max(100, 'Query "limit" must be at most 100')
    .default(50),
});

const notificationIdParamSchema = z.object({
  id: z.uuid('Parameter "id" must be a valid UUID'),
});

function emptyToUndefined(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === '' ? undefined : value.trim();
}

function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Validation failed';
}

export function parseListNotificationsRequest(c: Context): ListNotificationsQueryDto {
  const parsed = listNotificationsQuerySchema.safeParse({
    is_read: emptyToUndefined(c.req.query('is_read')),
    limit: emptyToUndefined(c.req.query('limit')),
  });
  if (!parsed.success) {
    throw new AppException(400, firstIssueMessage(parsed.error));
  }
  return parsed.data;
}

export function parseNotificationIdParam(c: Context): NotificationIdParamDto {
  const parsed = notificationIdParamSchema.safeParse({ id: c.req.param('id') });
  if (!parsed.success) {
    throw new AppException(400, firstIssueMessage(parsed.error));
  }
  return parsed.data;
}
