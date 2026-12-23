import type {
  NotificationChannel,
  NotificationRowDto,
  NotificationsListDto,
  NotificationsListMetaDto,
} from './notifications.dto.js';

export interface NotificationResource {
  readonly id: string;
  readonly action_draft_id: string | null;
  readonly channel: NotificationChannel;
  readonly title: string;
  readonly body: string;
  readonly is_read: boolean;
  readonly sent_at: string | null;
  readonly created_at: string;
}

export interface NotificationsListResource {
  readonly items: NotificationResource[];
  readonly unread_count: number;
  readonly meta: NotificationsListMetaDto;
}

export function toNotificationResource(row: NotificationRowDto): NotificationResource {
  return {
    id: row.id,
    action_draft_id: row.action_draft_id,
    channel: row.channel,
    title: row.title,
    body: row.body,
    is_read: row.is_read,
    sent_at: row.sent_at,
    created_at: row.created_at,
  };
}

export function toNotificationsListResource(dto: NotificationsListDto): NotificationsListResource {
  return {
    items: dto.rows.map(toNotificationResource),
    unread_count: dto.unreadCount,
    meta: {
      total: dto.meta.total,
      limit: dto.meta.limit,
      offset: dto.meta.offset,
    },
  };
}
