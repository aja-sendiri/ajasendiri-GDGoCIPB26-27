import { Hono } from 'hono';
import { approvalsRoute } from '../modules/approvals/approvals.route.js';
import { contextsRoute } from '../modules/contexts/contexts.route.js';

export const apiRoutes = new Hono();

apiRoutes.route('/approvals', approvalsRoute);
apiRoutes.route('/contexts', contextsRoute);
