import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { WorkspaceVariables } from '../../middleware/workspace.js';
import { resolveApprovalDetailRelations } from './approvals.detail.js';
import {
  parseApprovalDecisionRequest,
  parseApprovalIdParam,
  parseCreateApprovalRequest,
  parseListApprovalsRequest,
} from './approvals.request.js';
import {
  toApprovalDetailResource,
  toApprovalResource,
  toApprovalsListWithMetaResource,
} from './approvals.resource.js';
import {
  createApproval,
  decideApproval,
  deleteApproval,
  findApprovalById,
  listApprovalsWithMeta,
  retryFailedApproval,
} from './approvals.service.js';

export async function handleListApprovals(
  c: Context<{ Variables: WorkspaceVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const workspaceId = c.get('workspaceId');
  const query = parseListApprovalsRequest(c);
  const result = await listApprovalsWithMeta(query, user.id, workspaceId);
  return successResponse(c, toApprovalsListWithMetaResource(result));
}

export async function handleShowApproval(
  c: Context<{ Variables: WorkspaceVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const workspaceId = c.get('workspaceId');
  const workspace = c.get('workspace');
  const { id } = parseApprovalIdParam(c);
  const row = await findApprovalById(id, user.id, workspaceId);
  const relations = await resolveApprovalDetailRelations(row, user.id, workspaceId, {
    isDefaultWorkspace: workspace.is_default,
  });
  return successResponse(c, toApprovalDetailResource(row, relations));
}

export async function handleCreateApproval(
  c: Context<{ Variables: WorkspaceVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const workspaceId = c.get('workspaceId');
  const input = await parseCreateApprovalRequest(c);
  const row = await createApproval(input, user.id, workspaceId);
  return successResponse(c, toApprovalResource(row), 'Approval draft created', 201);
}

export async function handleDecideApproval(
  c: Context<{ Variables: WorkspaceVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const workspaceId = c.get('workspaceId');
  const { id } = parseApprovalIdParam(c);
  const input = await parseApprovalDecisionRequest(c);
  const row = await decideApproval(id, input, user.id, workspaceId);
  const message =
    input.decision === 'approve' ? 'Approval draft approved' : 'Approval draft rejected';
  return successResponse(c, toApprovalResource(row), message);
}

export async function handleRetryApproval(
  c: Context<{ Variables: WorkspaceVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const workspaceId = c.get('workspaceId');
  const { id } = parseApprovalIdParam(c);
  const row = await retryFailedApproval(id, user.id, workspaceId);
  return successResponse(c, toApprovalResource(row), 'Approval draft queued for retry');
}

export async function handleDeleteApproval(
  c: Context<{ Variables: WorkspaceVariables }>,
): Promise<Response> {
  const user = c.get('user');
  const workspaceId = c.get('workspaceId');
  const { id } = parseApprovalIdParam(c);
  await deleteApproval(id, user.id, workspaceId);
  return successResponse(c, null, 'Approval draft deleted');
}
