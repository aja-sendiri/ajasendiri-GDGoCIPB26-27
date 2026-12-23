export type NotificationChannel = 'in_app' | 'email' | 'both';

export interface ListNotificationsQueryDto {
  readonly is_read?: boolean | undefined;
  readonly limit: number;
  readonly offset?: number | undefined;
}

export interface NotificationIdParamDto {
  readonly id: string;
}

export interface NotificationRowDto {
  readonly id: string;
  readonly user_id: string;
  readonly action_draft_id: string | null;
  readonly channel: NotificationChannel;
  readonly title: string;
  readonly body: string;
  readonly is_read: boolean;
  readonly sent_at: string | null;
  readonly created_at: string;
}

export interface NotificationsListMetaDto {
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

export interface NotificationsPageDto {
  readonly rows: readonly NotificationRowDto[];
  readonly total: number;
}

export interface NotificationsListDto {
  readonly rows: readonly NotificationRowDto[];
  readonly unreadCount: number;
  readonly meta: NotificationsListMetaDto;
}

export interface NotificationsRepository {
  list(
    query: ListNotificationsQueryDto,
    userId: string,
    workspaceId: string,
  ): Promise<NotificationRowDto[]>;
  listPage?(
    query: ListNotificationsQueryDto,
    userId: string,
    workspaceId: string,
  ): Promise<NotificationsPageDto>;
  countUnread(userId: string, workspaceId: string): Promise<number>;
  markRead(id: string, userId: string, workspaceId: string): Promise<NotificationRowDto | null>;
  markAllRead(userId: string, workspaceId: string): Promise<number>;
}
