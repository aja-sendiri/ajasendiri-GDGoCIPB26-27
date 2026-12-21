import { Hono } from 'hono';
import { approvalsRoute } from '../modules/approvals/approvals.route.js';

export const apiRoutes = new Hono();

apiRoutes.route('/approvals', approvalsRoute);
