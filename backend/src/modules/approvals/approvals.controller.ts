import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { AuthVariables } from '../../middleware/auth.js';
import {
  parseApprovalDecisionRequest,
  parseApprovalIdParam,
  parseCreateApprovalRequest,
  parseListApprovalsRequest,
} from './approvals.request.js';
import { toApprovalResource, toApprovalsListResource } from './approvals.resource.js';
import {
  createApproval,
  decideApproval,
  deleteApproval,
  findApprovalById,
  listApprovals,
} from './approvals.service.js';

export async function handleListApprovals(
  c: Context<{ Variables: AuthVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const query = parseListApprovalsRequest(c);
  const rows = await listApprovals(query, user.id);
  return successResponse(c, toApprovalsListResource(rows));
}

export async function handleShowApproval(
  c: Context<{ Variables: AuthVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const { id } = parseApprovalIdParam(c);
  const row = await findApprovalById(id, user.id);
  return successResponse(c, toApprovalResource(row));
}

export async function handleCreateApproval(
  c: Context<{ Variables: AuthVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const input = await parseCreateApprovalRequest(c);
  const row = await createApproval(input, user.id);
  return successResponse(c, toApprovalResource(row), 'Approval draft created', 201);
}

export async function handleDecideApproval(
  c: Context<{ Variables: AuthVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const { id } = parseApprovalIdParam(c);
  const input = await parseApprovalDecisionRequest(c);
  const row = await decideApproval(id, input, user.id);
  const message =
    input.decision === 'approve' ? 'Approval draft approved' : 'Approval draft rejected';
  return successResponse(c, toApprovalResource(row), message);
}

export async function handleDeleteApproval(
  c: Context<{ Variables: AuthVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const { id } = parseApprovalIdParam(c);
  await deleteApproval(id, user.id);
  return successResponse(c, null, 'Approval draft deleted');
}
