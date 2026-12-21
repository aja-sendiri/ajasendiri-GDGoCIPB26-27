import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import { resolveOptionalUserId } from '../../middleware/auth.js';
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

export async function handleListApprovals(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const query = parseListApprovalsRequest(c);
  const rows = await listApprovals(query, userId);
  return successResponse(c, toApprovalsListResource(rows));
}

export async function handleShowApproval(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const { id } = parseApprovalIdParam(c);
  const row = await findApprovalById(id, userId);
  return successResponse(c, toApprovalResource(row));
}

export async function handleCreateApproval(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const input = await parseCreateApprovalRequest(c);
  const row = await createApproval(input, userId);
  return successResponse(c, toApprovalResource(row), 'Approval draft created', 201);
}

export async function handleDecideApproval(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const { id } = parseApprovalIdParam(c);
  const input = await parseApprovalDecisionRequest(c);
  const row = await decideApproval(id, input, userId);
  const message =
    input.decision === 'approve' ? 'Approval draft approved' : 'Approval draft rejected';
  return successResponse(c, toApprovalResource(row), message);
}

export async function handleDeleteApproval(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const { id } = parseApprovalIdParam(c);
  await deleteApproval(id, userId);
  return successResponse(c, null, 'Approval draft deleted');
}
