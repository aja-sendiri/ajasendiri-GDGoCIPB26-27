import { Hono } from 'hono';
import { approvalsRoute } from '../modules/approvals/approvals.route.js';
import { authRoute } from '../modules/auth/auth.route.js';
import { contextsRoute } from '../modules/contexts/contexts.route.js';

export const apiRoutes = new Hono();

apiRoutes.route('/approvals', approvalsRoute);
apiRoutes.route('/auth', authRoute);
apiRoutes.route('/contexts', contextsRoute);
