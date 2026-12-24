import {
  isGmailAuthUrl,
  isGmailMessageDetail,
  isGmailMessagesList,
  isGmailStatus,
  isGmailSyncResponse,
  type GmailAuthUrl,
  type GmailMessageDetail,
  type GmailMessagesList,
  type GmailStatus,
  type GmailSyncResponse,
} from '@/features/settings/types/schema';
import { apiRequest } from '@/lib/api-client';

export interface UpdateGmailSettingsPayload {
  readonly attachment_workspace_id?: string | null;
  readonly sync_enabled?: boolean;
}

export interface ListGmailMessagesParams {
  readonly limit: number;
  readonly offset: number;
  readonly q?: string;
  readonly hasAttachments?: boolean;
}

export async function getGmailStatus(signal: AbortSignal): Promise<GmailStatus> {
  return apiRequest('/api/gmail', isGmailStatus, { signal, skipWorkspaceHeader: true });
}

export async function createGmailAuthUrl(): Promise<GmailAuthUrl> {
  return apiRequest('/api/gmail/auth-url', isGmailAuthUrl, {
    method: 'POST',
    skipWorkspaceHeader: true,
  });
}

export async function connectGmail(code: string, state: string): Promise<GmailStatus> {
  return apiRequest('/api/gmail/connect', isGmailStatus, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, state }),
    skipWorkspaceHeader: true,
  });
}

export async function disconnectGmail(): Promise<GmailStatus> {
  return apiRequest('/api/gmail', isGmailStatus, {
    method: 'DELETE',
    skipWorkspaceHeader: true,
  });
}

export async function updateGmailSettings(
  payload: UpdateGmailSettingsPayload,
): Promise<GmailStatus> {
  return apiRequest('/api/gmail/settings', isGmailStatus, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    skipWorkspaceHeader: true,
  });
}

export async function triggerGmailSync(): Promise<GmailSyncResponse> {
  return apiRequest('/api/gmail/sync', isGmailSyncResponse, {
    method: 'POST',
    skipWorkspaceHeader: true,
  });
}

export function buildGmailMessagesQueryString(params: ListGmailMessagesParams): string {
  const search = new URLSearchParams();
  search.set('limit', String(params.limit));
  search.set('offset', String(params.offset));
  const trimmed = params.q?.trim() ?? '';
  if (trimmed !== '') {
    search.set('q', trimmed);
  }
  if (params.hasAttachments === true) {
    search.set('has_attachments', 'true');
  }
  return search.toString();
}

export async function listGmailMessages(
  params: ListGmailMessagesParams,
  signal: AbortSignal,
): Promise<GmailMessagesList> {
  const qs = buildGmailMessagesQueryString(params);
  return apiRequest(`/api/gmail/messages?${qs}`, isGmailMessagesList, {
    signal,
    skipWorkspaceHeader: true,
  });
}

export async function getGmailMessageDetail(
  messageId: string,
  signal: AbortSignal,
): Promise<GmailMessageDetail> {
  return apiRequest(`/api/gmail/messages/${encodeURIComponent(messageId)}`, isGmailMessageDetail, {
    signal,
    skipWorkspaceHeader: true,
  });
}
