import { Hono } from 'hono';
import { approvalsRoute } from '../modules/approvals/approvals.route.js';
import { authRoute } from '../modules/auth/auth.route.js';
import { chatRoute } from '../modules/chat/chat.route.js';
import { contextsRoute } from '../modules/contexts/contexts.route.js';
import { healthRoute } from '../modules/health/health.route.js';
import { notificationsRoute } from '../modules/notifications/notifications.route.js';
import { auditLogsRoute } from '../modules/audit-logs/audit-logs.route.js';
import { workspacesRoute } from '../modules/workspaces/workspaces.route.js';
import { backgroundJobsRoute } from '../modules/background-jobs/background-jobs.route.js';
import { gmailRoute } from '../modules/gmail/gmail.route.js';
import { skillsRoute } from '../modules/skills/skills.route.js';
import { preferencesRoute } from '../modules/preferences/preferences.route.js';

export const apiRoutes = new Hono();

apiRoutes.route('/approvals', approvalsRoute);
apiRoutes.route('/auth', authRoute);
apiRoutes.route('/chat', chatRoute);
apiRoutes.route('/contexts', contextsRoute);
apiRoutes.route('/health', healthRoute);
apiRoutes.route('/notifications', notificationsRoute);
apiRoutes.route('/audit-logs', auditLogsRoute);
apiRoutes.route('/workspaces', workspacesRoute);
apiRoutes.route('/background-jobs', backgroundJobsRoute);
apiRoutes.route('/gmail', gmailRoute);
apiRoutes.route('/skills', skillsRoute);
apiRoutes.route('/preferences', preferencesRoute);
