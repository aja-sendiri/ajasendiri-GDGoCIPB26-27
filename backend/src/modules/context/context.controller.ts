import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import { parseGetContextRequest } from './context.request.js';
import { toContextResource } from './context.resource.js';
import { getContextStatus } from './context.service.js';

export function handleGetContext(c: Context): Response {
  const query = parseGetContextRequest(c);
  const status = getContextStatus(query);
  const resource = toContextResource(status);
  return successResponse(c, resource);
}
