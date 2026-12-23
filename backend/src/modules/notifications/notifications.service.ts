import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  ListNotificationsQueryDto,
  NotificationRowDto,
  NotificationsListDto,
  NotificationsPageDto,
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
    throw new AppException(500, 'Data notifikasi dari server tidak valid.');
  }
  return parsed.data;
}

function resolveOffset(query: ListNotificationsQueryDto): number {
  return query.offset ?? 0;
}

export function throwSanitizedNotificationsDbError(
  operation: string,
  error: { readonly code?: string | undefined; readonly message: string },
  publicMessage: string,
): never {
  console.error(
    JSON.stringify({
      scope: 'notifications_repository',
      operation,
      code: error.code ?? null,
    }),
  );
  throw new AppException(500, publicMessage);
}

async function fetchNotificationsPage(
  query: ListNotificationsQueryDto,
  userId: string,
  workspaceId: string,
): Promise<NotificationsPageDto> {
  const offset = resolveOffset(query);
  let builder = getSupabaseAdmin()
    .from('notifications')
    .select(NOTIFICATION_COLUMNS, { count: 'exact' })
    .eq('user_id', userId)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (query.is_read !== undefined) {
    builder = builder.eq('is_read', query.is_read);
  }

  const { data, count, error } = await builder.range(offset, offset + query.limit - 1);
  if (error !== null) {
    throwSanitizedNotificationsDbError(
      'listPage',
      error,
      'Gagal memuat notifikasi. Silakan coba lagi.',
    );
  }
  const rows = parseRows(data ?? []);
  return {
    rows,
    total: count ?? rows.length,
  };
}

export const supabaseNotificationsRepository: NotificationsRepository = {
  async list(query, userId, workspaceId) {
    const page = await fetchNotificationsPage(query, userId, workspaceId);
    return [...page.rows];
  },

  listPage: fetchNotificationsPage,

  async countUnread(userId, workspaceId) {
    const { count, error } = await getSupabaseAdmin()
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .eq('is_read', false);

    if (error !== null) {
      throwSanitizedNotificationsDbError(
        'countUnread',
        error,
        'Gagal menghitung notifikasi belum dibaca. Silakan coba lagi.',
      );
    }
    return count ?? 0;
  },

  async markRead(id, userId, workspaceId) {
    const { data, error } = await getSupabaseAdmin()
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .select(NOTIFICATION_COLUMNS);

    if (error !== null) {
      throwSanitizedNotificationsDbError(
        'markRead',
        error,
        'Gagal menandai notifikasi sebagai sudah dibaca. Silakan coba lagi.',
      );
    }
    return parseRows(data ?? [])[0] ?? null;
  },

  async markAllRead(userId, workspaceId) {
    const { data, error } = await getSupabaseAdmin()
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .eq('is_read', false)
      .select('id');

    if (error !== null) {
      throwSanitizedNotificationsDbError(
        'markAllRead',
        error,
        'Gagal menandai semua notifikasi sebagai sudah dibaca. Silakan coba lagi.',
      );
    }
    return Array.isArray(data) ? data.length : 0;
  },
};

export async function listNotifications(
  query: ListNotificationsQueryDto,
  userId: string,
  workspaceId: string,
  repo: NotificationsRepository = supabaseNotificationsRepository,
): Promise<NotificationsListDto> {
  const offset = resolveOffset(query);
  const [page, unreadCount] = await Promise.all([
    repo.listPage !== undefined
      ? repo.listPage(query, userId, workspaceId)
      : repo.list(query, userId, workspaceId).then((rows) => ({ rows, total: rows.length })),
    repo.countUnread(userId, workspaceId),
  ]);
  return {
    rows: page.rows,
    unreadCount,
    meta: {
      total: page.total,
      limit: query.limit,
      offset,
    },
  };
}

export async function markNotificationRead(
  id: string,
  userId: string,
  workspaceId: string,
  repo: NotificationsRepository = supabaseNotificationsRepository,
): Promise<NotificationRowDto> {
  const row = await repo.markRead(id, userId, workspaceId);
  if (row === null) {
    throw new AppException(404, 'Notifikasi tidak ditemukan.');
  }
  return row;
}

export async function markAllNotificationsRead(
  userId: string,
  workspaceId: string,
  repo: NotificationsRepository = supabaseNotificationsRepository,
): Promise<number> {
  return repo.markAllRead(userId, workspaceId);
}
