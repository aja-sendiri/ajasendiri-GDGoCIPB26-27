import { Hono } from 'hono';
import { requireAuth, requireAuthStrict, type AuthVariables } from '../../middleware/auth.js';
import {
  handleConnectGmail,
  handleCreateGmailAuthUrl,
  handleDisconnectGmail,
  handleGetGmailStatus,
} from './gmail.controller.js';

export const gmailRoute = new Hono<{ Variables: AuthVariables }>();

gmailRoute.get('/', requireAuth, handleGetGmailStatus);
gmailRoute.post('/auth-url', requireAuthStrict, handleCreateGmailAuthUrl);
gmailRoute.post('/connect', requireAuthStrict, handleConnectGmail);
gmailRoute.delete('/', requireAuthStrict, handleDisconnectGmail);
