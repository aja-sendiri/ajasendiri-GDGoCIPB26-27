import { Hono } from 'hono';
import { requireAuth, requireAuthStrict } from '../../middleware/auth.js';
import { requireWorkspace, type WorkspaceVariables } from '../../middleware/workspace.js';
import {
  handleCreateApproval,
  handleDecideApproval,
  handleDeleteApproval,
  handleListApprovals,
  handleRetryApproval,
  handleShowApproval,
} from './approvals.controller.js';

export const approvalsRoute = new Hono<{ Variables: WorkspaceVariables }>();

approvalsRoute.get('/', requireAuth, requireWorkspace, handleListApprovals);
approvalsRoute.get('/:id', requireAuth, requireWorkspace, handleShowApproval);
approvalsRoute.post('/', requireAuth, requireWorkspace, handleCreateApproval);
approvalsRoute.patch('/:id/decision', requireAuthStrict, requireWorkspace, handleDecideApproval);
approvalsRoute.post('/:id/retry', requireAuthStrict, requireWorkspace, handleRetryApproval);
approvalsRoute.delete('/:id', requireAuth, requireWorkspace, handleDeleteApproval);
