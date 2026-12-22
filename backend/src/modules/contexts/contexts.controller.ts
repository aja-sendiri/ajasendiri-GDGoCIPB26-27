import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { AuthVariables } from '../../middleware/auth.js';
import {
  parseContextIdParam,
  parseListContextsRequest,
  parseRegisterContextRequest,
  parseUploadContextRequest,
} from './contexts.request.js';
import {
  toContextCreateResource,
  toContextFileResource,
  toContextsListResource,
} from './contexts.resource.js';
import {
  deleteContextFile,
  findContextById,
  listContexts,
  registerContextFile,
  uploadContextFile,
} from './contexts.service.js';

type AuthContext = Context<{ Variables: AuthVariables }>;

export async function handleListContexts(c: AuthContext): Promise<Response> {
  const userId = c.get('user').id;
  const query = parseListContextsRequest(c);
  const rows = await listContexts(query, userId);
  return successResponse(c, toContextsListResource(rows));
}

export async function handleShowContext(c: AuthContext): Promise<Response> {
  const userId = c.get('user').id;
  const { id } = parseContextIdParam(c);
  const row = await findContextById(id, userId);
  return successResponse(c, toContextFileResource(row));
}

export async function handleRegisterContext(c: AuthContext): Promise<Response> {
  const userId = c.get('user').id;
  const input = await parseRegisterContextRequest(c);
  const { row, duplicateMatch } = await registerContextFile(input, userId);
  const message =
    duplicateMatch === null
      ? 'Context file registered'
      : 'Context file registered with duplicate warning';
  return successResponse(c, toContextCreateResource(row, duplicateMatch), message, 201);
}

export async function handleUploadContext(c: AuthContext): Promise<Response> {
  const userId = c.get('user').id;
  const input = await parseUploadContextRequest(c);
  const { row, duplicateMatch } = await uploadContextFile(input, userId);
  const message =
    duplicateMatch === null
      ? 'Context file uploaded'
      : 'Context file uploaded with duplicate warning';
  return successResponse(c, toContextCreateResource(row, duplicateMatch), message, 201);
}

export async function handleDeleteContext(c: AuthContext): Promise<Response> {
  const userId = c.get('user').id;
  const { id } = parseContextIdParam(c);
  await deleteContextFile(id, userId);
  return successResponse(c, null, 'Context file deleted');
}
