import { Hono } from 'hono';
import { requireAuth, type AuthVariables } from '../../middleware/auth.js';
import {
  handleListNotifications,
  handleMarkAllNotificationsRead,
  handleMarkNotificationRead,
} from './notifications.controller.js';

export const notificationsRoute = new Hono<{ Variables: AuthVariables }>();

notificationsRoute.use('*', requireAuth);

notificationsRoute.get('/', handleListNotifications);
notificationsRoute.patch('/read-all', handleMarkAllNotificationsRead);
notificationsRoute.patch('/:id/read', handleMarkNotificationRead);
