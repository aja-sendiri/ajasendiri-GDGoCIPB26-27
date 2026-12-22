import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { AuthVariables } from '../../middleware/auth.js';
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

type AuthContext = Context<{ Variables: AuthVariables }>;

export async function handleListNotifications(c: AuthContext): Promise<Response> {
  const query = parseListNotificationsRequest(c);
  const result = await listNotifications(query, c.get('user').id);
  return successResponse(c, toNotificationsListResource(result));
}

export async function handleMarkNotificationRead(c: AuthContext): Promise<Response> {
  const { id } = parseNotificationIdParam(c);
  const row = await markNotificationRead(id, c.get('user').id);
  return successResponse(c, toNotificationResource(row), 'Notification marked as read');
}

export async function handleMarkAllNotificationsRead(c: AuthContext): Promise<Response> {
  const updatedCount = await markAllNotificationsRead(c.get('user').id);
  return successResponse(c, { updated_count: updatedCount }, 'All notifications marked as read');
}
