import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type { ListNotificationsQueryDto, NotificationIdParamDto } from './notifications.dto.js';

export const DEFAULT_NOTIFICATIONS_LIMIT = 50;
export const MAX_NOTIFICATIONS_LIMIT = 100;
export const MAX_NOTIFICATIONS_OFFSET = 10_000;

export const notificationChannelSchema = z.enum(['in_app', 'email', 'both']);

const listNotificationsQuerySchema = z.object({
  is_read: z
    .enum(['true', 'false'], 'Parameter "is_read" harus bernilai "true" atau "false".')
    .transform((value) => value === 'true')
    .optional(),
  limit: z.coerce
    .number('Parameter "limit" harus berupa angka.')
    .int('Parameter "limit" harus berupa bilangan bulat.')
    .min(1, 'Parameter "limit" minimal 1.')
    .max(MAX_NOTIFICATIONS_LIMIT, `Parameter "limit" maksimal ${MAX_NOTIFICATIONS_LIMIT}.`)
    .default(DEFAULT_NOTIFICATIONS_LIMIT),
  offset: z.coerce
    .number('Parameter "offset" harus berupa angka.')
    .int('Parameter "offset" harus berupa bilangan bulat.')
    .min(0, 'Parameter "offset" minimal 0.')
    .max(MAX_NOTIFICATIONS_OFFSET, `Parameter "offset" maksimal ${MAX_NOTIFICATIONS_OFFSET}.`)
    .default(0),
});

const notificationIdParamSchema = z.object({
  id: z.uuid('Parameter "id" harus berupa UUID yang valid.'),
});

function emptyToUndefined(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === '' ? undefined : value.trim();
}

function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Validasi parameter gagal.';
}

export function parseListNotificationsRequest(c: Context): ListNotificationsQueryDto {
  const parsed = listNotificationsQuerySchema.safeParse({
    is_read: emptyToUndefined(c.req.query('is_read')),
    limit: emptyToUndefined(c.req.query('limit')),
    offset: emptyToUndefined(c.req.query('offset')),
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
