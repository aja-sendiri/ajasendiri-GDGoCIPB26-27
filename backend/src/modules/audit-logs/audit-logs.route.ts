import { Hono } from 'hono';
import { requireAuth, type AuthVariables } from '../../middleware/auth.js';
import { handleListAuditLogs } from './audit-logs.controller.js';

export const auditLogsRoute = new Hono<{ Variables: AuthVariables }>();

auditLogsRoute.use('*', requireAuth);

auditLogsRoute.get('/', handleListAuditLogs);
