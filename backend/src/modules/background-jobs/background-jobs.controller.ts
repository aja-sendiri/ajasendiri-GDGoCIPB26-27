import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { WorkspaceVariables } from '../../middleware/workspace.js';
import { parseListBackgroundJobsRequest } from './background-jobs.request.js';
import { toBackgroundJobsListResource } from './background-jobs.resource.js';
import { listBackgroundJobs } from './background-jobs.service.js';

export async function handleListBackgroundJobs(
  c: Context<{ Variables: WorkspaceVariables }>,
): Promise<Response> {
  const query = parseListBackgroundJobsRequest(c);
  const rows = await listBackgroundJobs(query, c.get('user').id, c.get('workspaceId'));
  return successResponse(c, toBackgroundJobsListResource(rows));
}
