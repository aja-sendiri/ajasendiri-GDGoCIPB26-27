import { Hono } from 'hono';
import { requireAuth } from '../../middleware/auth.js';
import { requireWorkspace, type WorkspaceVariables } from '../../middleware/workspace.js';
import {
  handleListNotifications,
  handleMarkAllNotificationsRead,
  handleMarkNotificationRead,
} from './notifications.controller.js';

export const notificationsRoute = new Hono<{ Variables: WorkspaceVariables }>();

notificationsRoute.use('*', requireAuth, requireWorkspace);

notificationsRoute.get('/', handleListNotifications);
notificationsRoute.patch('/read-all', handleMarkAllNotificationsRead);
notificationsRoute.patch('/:id/read', handleMarkNotificationRead);
