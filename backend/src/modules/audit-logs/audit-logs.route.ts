import { Hono } from 'hono';
import { requireAuth } from '../../middleware/auth.js';
import { requireWorkspace, type WorkspaceVariables } from '../../middleware/workspace.js';
import { handleListAuditLogs } from './audit-logs.controller.js';

export const auditLogsRoute = new Hono<{ Variables: WorkspaceVariables }>();

auditLogsRoute.use('*', requireAuth, requireWorkspace);

auditLogsRoute.get('/', handleListAuditLogs);
