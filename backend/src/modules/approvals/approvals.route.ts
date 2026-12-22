import { Hono } from 'hono';
import {
  requireAuth,
  requireAuthStrict,
  type AuthVariables,
} from '../../middleware/auth.js';
import {
  handleCreateApproval,
  handleDecideApproval,
  handleDeleteApproval,
  handleListApprovals,
  handleShowApproval,
} from './approvals.controller.js';

export const approvalsRoute = new Hono<{ Variables: AuthVariables }>();

approvalsRoute.get('/', requireAuth, handleListApprovals);
approvalsRoute.get('/:id', requireAuth, handleShowApproval);
approvalsRoute.post('/', requireAuth, handleCreateApproval);
approvalsRoute.patch('/:id/decision', requireAuthStrict, handleDecideApproval);
approvalsRoute.delete('/:id', requireAuth, handleDeleteApproval);
