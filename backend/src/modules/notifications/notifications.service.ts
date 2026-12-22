import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  ListNotificationsQueryDto,
  NotificationRowDto,
  NotificationsListDto,
  NotificationsRepository,
} from './notifications.dto.js';
import { notificationChannelSchema } from './notifications.request.js';

const NOTIFICATION_COLUMNS =
  'id, user_id, action_draft_id, channel, title, body, is_read, sent_at, created_at';

const notificationRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  action_draft_id: z.string().nullable(),
  channel: notificationChannelSchema,
  title: z.string(),
  body: z.string(),
  is_read: z.boolean(),
  sent_at: z.string().nullable(),
  created_at: z.string(),
});

const notificationRowsSchema = z.array(notificationRowSchema);

function parseRows(raw: unknown): NotificationRowDto[] {
  const parsed = notificationRowsSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Database rows for notifications failed validation');
  }
  return parsed.data;
}

export const supabaseNotificationsRepository: NotificationsRepository = {
  async list(query, userId) {
    let builder = getSupabaseAdmin()
      .from('notifications')
      .select(NOTIFICATION_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(query.limit);

    if (query.is_read !== undefined) {
      builder = builder.eq('is_read', query.is_read);
    }

    const { data, error } = await builder;
    if (error !== null) {
      throw new AppException(500, error.message);
    }
    return parseRows(data ?? []);
  },

  async countUnread(userId) {
    const { count, error } = await getSupabaseAdmin()
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error !== null) {
      throw new AppException(500, error.message);
    }
    return count ?? 0;
  },

  async markRead(id, userId) {
    const { data, error } = await getSupabaseAdmin()
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', userId)
      .select(NOTIFICATION_COLUMNS);

    if (error !== null) {
      throw new AppException(500, error.message);
    }
    return parseRows(data ?? [])[0] ?? null;
  },

  async markAllRead(userId) {
    const { data, error } = await getSupabaseAdmin()
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false)
      .select('id');

    if (error !== null) {
      throw new AppException(500, error.message);
    }
    return Array.isArray(data) ? data.length : 0;
  },
};

export async function listNotifications(
  query: ListNotificationsQueryDto,
  userId: string,
  repo: NotificationsRepository = supabaseNotificationsRepository,
): Promise<NotificationsListDto> {
  const [rows, unreadCount] = await Promise.all([repo.list(query, userId), repo.countUnread(userId)]);
  return { rows, unreadCount };
}

export async function markNotificationRead(
  id: string,
  userId: string,
  repo: NotificationsRepository = supabaseNotificationsRepository,
): Promise<NotificationRowDto> {
  const row = await repo.markRead(id, userId);
  if (row === null) {
    throw new AppException(404, 'Notification not found');
  }
  return row;
}

export async function markAllNotificationsRead(
  userId: string,
  repo: NotificationsRepository = supabaseNotificationsRepository,
): Promise<number> {
  return repo.markAllRead(userId);
}
