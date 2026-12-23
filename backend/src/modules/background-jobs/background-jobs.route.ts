import { Hono } from 'hono';
import { requireAuth } from '../../middleware/auth.js';
import { requireWorkspace, type WorkspaceVariables } from '../../middleware/workspace.js';
import { handleListBackgroundJobs } from './background-jobs.controller.js';

export const backgroundJobsRoute = new Hono<{ Variables: WorkspaceVariables }>();

backgroundJobsRoute.use('*', requireAuth, requireWorkspace);
backgroundJobsRoute.get('/', handleListBackgroundJobs);
