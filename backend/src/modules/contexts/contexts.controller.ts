import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { WorkspaceVariables } from '../../middleware/workspace.js';
import {
  parseContextIdParam,
  parseListContextsRequest,
  parseRegisterContextRequest,
  parseUploadContextRequest,
} from './contexts.request.js';
import {
  toContextCreateResource,
  toContextDownloadResource,
  toContextFileResource,
  toContextsListResource,
} from './contexts.resource.js';
import {
  deleteContextFile,
  findContextById,
  getContextDownloadUrl,
  listContextsWithMeta,
  registerContextFile,
  uploadContextFile,
} from './contexts.service.js';

type ScopedContext = Context<{ Variables: WorkspaceVariables }>;

export async function handleListContexts(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspaceId = c.get('workspaceId');
  const query = parseListContextsRequest(c);
  const result = await listContextsWithMeta(query, userId, workspaceId);
  return successResponse(
    c,
    toContextsListResource(result.rows, {
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    }),
  );
}

export async function handleDownloadContext(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspace = c.get('workspace');
  const { id } = parseContextIdParam(c);
  const download = await getContextDownloadUrl(id, userId, workspace.id, undefined, {
    isDefaultWorkspace: workspace.is_default,
  });
  return successResponse(c, toContextDownloadResource(download));
}

export async function handleShowContext(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspaceId = c.get('workspaceId');
  const { id } = parseContextIdParam(c);
  const row = await findContextById(id, userId, workspaceId);
  return successResponse(c, toContextFileResource(row));
}

export async function handleRegisterContext(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspaceId = c.get('workspaceId');
  const input = await parseRegisterContextRequest(c);
  const { row, duplicateMatch } = await registerContextFile(input, userId, workspaceId);
  const message =
    duplicateMatch === null
      ? 'Context file registered'
      : 'Context file registered with duplicate warning';
  return successResponse(c, toContextCreateResource(row, duplicateMatch), message, 201);
}

export async function handleUploadContext(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspaceId = c.get('workspaceId');
  const input = await parseUploadContextRequest(c);
  const { row, duplicateMatch } = await uploadContextFile(input, userId, workspaceId);
  const message =
    duplicateMatch === null
      ? 'Context file uploaded'
      : 'Context file uploaded with duplicate warning';
  return successResponse(c, toContextCreateResource(row, duplicateMatch), message, 201);
}

export async function handleDeleteContext(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspace = c.get('workspace');
  const { id } = parseContextIdParam(c);
  await deleteContextFile(id, userId, workspace.id, undefined, {
    isDefaultWorkspace: workspace.is_default,
  });
  return successResponse(c, null, 'Context file deleted');
}
