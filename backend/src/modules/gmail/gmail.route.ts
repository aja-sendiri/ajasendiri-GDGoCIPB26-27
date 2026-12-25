import { Hono } from 'hono';
import { requireAuth, requireAuthStrict, type AuthVariables } from '../../middleware/auth.js';
import {
  handleConnectGmail,
  handleCreateGmailAuthUrl,
  handleDisconnectGmail,
  handleGetGmailMessageDetail,
  handleGetGmailStatus,
  handleListGmailMessages,
  handleTriggerGmailSync,
  handleUpdateGmailSettings,
} from './gmail.controller.js';

export const gmailRoute = new Hono<{ Variables: AuthVariables }>();

gmailRoute.get('/', requireAuth, handleGetGmailStatus);
gmailRoute.post('/auth-url', requireAuthStrict, handleCreateGmailAuthUrl);
gmailRoute.post('/connect', requireAuthStrict, handleConnectGmail);
gmailRoute.delete('/', requireAuthStrict, handleDisconnectGmail);
gmailRoute.patch('/settings', requireAuthStrict, handleUpdateGmailSettings);
gmailRoute.post('/sync', requireAuthStrict, handleTriggerGmailSync);
gmailRoute.get('/messages', requireAuth, handleListGmailMessages);
gmailRoute.get('/messages/:id', requireAuth, handleGetGmailMessageDetail);
