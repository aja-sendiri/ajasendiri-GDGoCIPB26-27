import { Hono } from 'hono';
import {
  requireAuth,
  requireAuthStrict,
  type AuthVariables,
} from '../../middleware/auth.js';
import {
  handleGetMe,
  handleGetSession,
  handleLogout,
  handleUpdateMe,
} from './auth.controller.js';

export const authRoute = new Hono<{ Variables: AuthVariables }>();

authRoute.get('/session', requireAuth, handleGetSession);
authRoute.get('/me', requireAuth, handleGetMe);
authRoute.patch('/me', requireAuthStrict, handleUpdateMe);
authRoute.post('/logout', requireAuthStrict, handleLogout);
