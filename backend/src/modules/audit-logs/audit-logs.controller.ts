import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { WorkspaceVariables } from '../../middleware/workspace.js';
import { parseListAuditLogsRequest } from './audit-logs.request.js';
import { toAuditLogsListResource } from './audit-logs.resource.js';
import { listAuditLogs } from './audit-logs.service.js';

export async function handleListAuditLogs(
  c: Context<{ Variables: WorkspaceVariables }>,
): Promise<Response> {
  const query = parseListAuditLogsRequest(c);
  const rows = await listAuditLogs(query, c.get('user').id, c.get('workspaceId'));
  return successResponse(c, toAuditLogsListResource(rows));
}
