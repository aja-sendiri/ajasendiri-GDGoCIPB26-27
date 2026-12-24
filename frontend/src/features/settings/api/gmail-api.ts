import {
  isGmailAuthUrl,
  isGmailStatus,
  type GmailAuthUrl,
  type GmailStatus,
} from '@/features/settings/types/schema';
import { apiRequest } from '@/lib/api-client';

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
