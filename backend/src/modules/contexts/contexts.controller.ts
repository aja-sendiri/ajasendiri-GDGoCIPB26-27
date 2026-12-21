import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import { resolveOptionalUserId } from '../../middleware/auth.js';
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

export async function handleListContexts(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const query = parseListContextsRequest(c);
  const rows = await listContexts(query, userId);
  return successResponse(c, toContextsListResource(rows));
}

export async function handleShowContext(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const { id } = parseContextIdParam(c);
  const row = await findContextById(id, userId);
  return successResponse(c, toContextFileResource(row));
}

export async function handleRegisterContext(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const input = await parseRegisterContextRequest(c);
  const { row, duplicateMatch } = await registerContextFile(input, userId);
  const message =
    duplicateMatch === null
      ? 'Context file registered'
      : 'Context file registered with duplicate warning';
  return successResponse(c, toContextCreateResource(row, duplicateMatch), message, 201);
}

export async function handleUploadContext(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const input = await parseUploadContextRequest(c);
  const { row, duplicateMatch } = await uploadContextFile(input, userId);
  const message =
    duplicateMatch === null
      ? 'Context file uploaded'
      : 'Context file uploaded with duplicate warning';
  return successResponse(c, toContextCreateResource(row, duplicateMatch), message, 201);
}

export async function handleDeleteContext(c: Context): Promise<Response> {
  const userId = await resolveOptionalUserId(c);
  const { id } = parseContextIdParam(c);
  await deleteContextFile(id, userId);
  return successResponse(c, null, 'Context file deleted');
}
