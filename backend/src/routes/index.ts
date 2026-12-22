import { Hono } from 'hono';
import { approvalsRoute } from '../modules/approvals/approvals.route.js';
import { authRoute } from '../modules/auth/auth.route.js';
import { chatRoute } from '../modules/chat/chat.route.js';
import { healthRoute } from '../modules/health/health.route.js';

export const apiRoutes = new Hono();

apiRoutes.route('/approvals', approvalsRoute);
apiRoutes.route('/auth', authRoute);
apiRoutes.route('/chat', chatRoute);
apiRoutes.route('/health', healthRoute);
