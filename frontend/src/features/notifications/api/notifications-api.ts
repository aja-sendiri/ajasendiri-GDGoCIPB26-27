import { apiRequest } from '@/lib/api-client';
import {
  isMarkAllReadResponse,
  isNotificationItem,
  isNotificationsListResponse,
  type MarkAllReadResponse,
  type NotificationItem,
  type NotificationsListResponse,
} from '@/features/notifications/types/schema';

export interface GetNotificationsParams {
  readonly is_read?: boolean | undefined;
  readonly limit?: number | undefined;
  readonly offset?: number | undefined;
}

export function buildNotificationsQueryString(params?: GetNotificationsParams): string {
  if (params === undefined) {
    return '';
  }

  const searchParams = new URLSearchParams();
  if (params.is_read !== undefined) {
    searchParams.set('is_read', String(params.is_read));
  }
  if (params.limit !== undefined) {
    searchParams.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    searchParams.set('offset', String(params.offset));
  }

  const query = searchParams.toString();
  return query === '' ? '' : `?${query}`;
}

export interface GetNotificationsOptions {
  readonly silent?: boolean | undefined;
}

export async function getNotifications(
  params?: GetNotificationsParams,
  signal?: AbortSignal,
  workspaceId?: string | null,
  options?: GetNotificationsOptions,
): Promise<NotificationsListResponse> {
  const queryString = buildNotificationsQueryString(params);
  return apiRequest(`/api/notifications${queryString}`, isNotificationsListResponse, {
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
    ...(options?.silent === true ? { silent: true } : {}),
  });
}

export async function markNotificationRead(
  id: string,
  workspaceId?: string | null,
  signal?: AbortSignal,
): Promise<NotificationItem> {
  return apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, isNotificationItem, {
    method: 'PATCH',
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
  });
}

export async function markAllNotificationsRead(
  workspaceId?: string | null,
  signal?: AbortSignal,
): Promise<MarkAllReadResponse> {
  return apiRequest('/api/notifications/read-all', isMarkAllReadResponse, {
    method: 'PATCH',
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
  });
}
