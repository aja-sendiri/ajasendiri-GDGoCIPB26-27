import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { WorkspaceVariables } from '../../middleware/workspace.js';
import {
  parseListNotificationsRequest,
  parseNotificationIdParam,
} from './notifications.request.js';
import {
  toNotificationResource,
  toNotificationsListResource,
} from './notifications.resource.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications.service.js';

type WorkspaceContext = Context<{ Variables: WorkspaceVariables }>;

export async function handleListNotifications(c: WorkspaceContext): Promise<Response> {
  const query = parseListNotificationsRequest(c);
  const result = await listNotifications(query, c.get('user').id, c.get('workspaceId'));
  return successResponse(
    c,
    toNotificationsListResource(result),
    'Daftar notifikasi berhasil dimuat.',
  );
}

export async function handleMarkNotificationRead(c: WorkspaceContext): Promise<Response> {
  const { id } = parseNotificationIdParam(c);
  const row = await markNotificationRead(id, c.get('user').id, c.get('workspaceId'));
  return successResponse(
    c,
    toNotificationResource(row),
    'Notifikasi ditandai sudah dibaca.',
  );
}

export async function handleMarkAllNotificationsRead(c: WorkspaceContext): Promise<Response> {
  const updatedCount = await markAllNotificationsRead(c.get('user').id, c.get('workspaceId'));
  return successResponse(
    c,
    { updated_count: updatedCount },
    'Semua notifikasi ditandai sudah dibaca.',
  );
}
