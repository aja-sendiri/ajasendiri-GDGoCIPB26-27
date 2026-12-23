import { z } from 'zod';

export const notificationChannelSchema = z.enum(['in_app', 'email', 'both']);
export type NotificationChannel = z.infer<typeof notificationChannelSchema>;

export const notificationFilterSchema = z.enum(['all', 'unread']);
export type NotificationFilter = z.infer<typeof notificationFilterSchema>;

export const notificationItemSchema = z.object({
  id: z.string().min(1),
  action_draft_id: z.string().nullable(),
  channel: notificationChannelSchema,
  title: z.string(),
  body: z.string(),
  is_read: z.boolean(),
  sent_at: z.string().nullable(),
  created_at: z.string().min(1),
});

export type NotificationItem = z.infer<typeof notificationItemSchema>;

export const notificationsMetaSchema = z.object({
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});

export type NotificationsMeta = z.infer<typeof notificationsMetaSchema>;

export const notificationsListResponseSchema = z.object({
  items: z.array(notificationItemSchema),
  unread_count: z.number().int().nonnegative(),
  meta: notificationsMetaSchema,
});

export type NotificationsListResponse = z.infer<typeof notificationsListResponseSchema>;

export const markAllReadResponseSchema = z.object({
  updated_count: z.number().int().nonnegative(),
});

export type MarkAllReadResponse = z.infer<typeof markAllReadResponseSchema>;

export function isNotificationItem(value: unknown): value is NotificationItem {
  return notificationItemSchema.safeParse(value).success;
}

export function isNotificationsListResponse(value: unknown): value is NotificationsListResponse {
  return notificationsListResponseSchema.safeParse(value).success;
}

export function isMarkAllReadResponse(value: unknown): value is MarkAllReadResponse {
  return markAllReadResponseSchema.safeParse(value).success;
}
