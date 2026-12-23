import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import { isGoogleConfigured } from '../../lib/google-oauth.js';
import type { AuthVariables } from '../../middleware/auth.js';
import { parseConnectGmailRequest } from './gmail.request.js';
import { toGmailStatusResource } from './gmail.resource.js';
import {
  connectGmail,
  createGmailAuthUrl,
  disconnectGmail,
  getGmailConnection,
} from './gmail.service.js';

type AuthContext = Context<{ Variables: AuthVariables }>;

export async function handleGetGmailStatus(c: AuthContext): Promise<Response> {
  const connection = await getGmailConnection(c.get('user').id);
  return successResponse(c, toGmailStatusResource(connection, isGoogleConfigured()));
}

export async function handleCreateGmailAuthUrl(c: AuthContext): Promise<Response> {
  return successResponse(c, { url: createGmailAuthUrl(c.get('user').id) });
}

export async function handleConnectGmail(c: AuthContext): Promise<Response> {
  const input = await parseConnectGmailRequest(c);
  const connection = await connectGmail(c.get('user').id, input);
  return successResponse(c, toGmailStatusResource(connection, true), 'Gmail terhubung');
}

export async function handleDisconnectGmail(c: AuthContext): Promise<Response> {
  await disconnectGmail(c.get('user').id);
  return successResponse(c, toGmailStatusResource(null, isGoogleConfigured()), 'Gmail diputuskan');
}
