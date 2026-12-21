import { Hono } from 'hono';
import {
  handleCreateApproval,
  handleDecideApproval,
  handleDeleteApproval,
  handleListApprovals,
  handleShowApproval,
} from './approvals.controller.js';

export const approvalsRoute = new Hono();

approvalsRoute.get('/', handleListApprovals);
approvalsRoute.get('/:id', handleShowApproval);
approvalsRoute.post('/', handleCreateApproval);
approvalsRoute.patch('/:id/decision', handleDecideApproval);
approvalsRoute.delete('/:id', handleDeleteApproval);
