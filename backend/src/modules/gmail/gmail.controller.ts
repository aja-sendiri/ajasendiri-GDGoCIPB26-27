import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import { isGoogleConfigured } from '../../lib/google-oauth.js';
import type { AuthVariables } from '../../middleware/auth.js';
import {
  parseConnectGmailRequest,
  parseGmailMessageIdParam,
  parseListGmailMessagesRequest,
  parseUpdateGmailSettingsRequest,
} from './gmail.request.js';
import {
  toGmailMessageDetailResource,
  toGmailMessagesListResource,
  toGmailStatusResource,
} from './gmail.resource.js';
import {
  connectGmail,
  createGmailAuthUrl,
  disconnectGmail,
  getGmailConnection,
  getGmailMessageDetail,
  listGmailMessages,
  triggerGmailSync,
  updateGmailSettings,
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

export async function handleUpdateGmailSettings(c: AuthContext): Promise<Response> {
  const input = await parseUpdateGmailSettingsRequest(c);
  const connection = await updateGmailSettings(c.get('user').id, input);
  return successResponse(
    c,
    toGmailStatusResource(connection, isGoogleConfigured()),
    'Pengaturan Gmail diperbarui',
  );
}

export async function handleTriggerGmailSync(c: AuthContext): Promise<Response> {
  const result = await triggerGmailSync(c.get('user').id);
  return successResponse(
    c,
    result,
    result.status === 'already_queued'
      ? 'Sinkronisasi Gmail sedang berjalan'
      : 'Sinkronisasi Gmail dijadwalkan',
    202,
  );
}

export async function handleListGmailMessages(c: AuthContext): Promise<Response> {
  const query = parseListGmailMessagesRequest(c);
  const page = await listGmailMessages(c.get('user').id, query);
  return successResponse(c, toGmailMessagesListResource(page));
}

export async function handleGetGmailMessageDetail(c: AuthContext): Promise<Response> {
  const messageId = parseGmailMessageIdParam(c);
  const message = await getGmailMessageDetail(c.get('user').id, messageId);
  return successResponse(c, toGmailMessageDetailResource(message));
}
