import { apiRequest } from '@/lib/api-client';
import {
  isConversationsListResource,
  type ConversationsListResource,
} from '../types/schema';

export interface GetConversationsParams {
  readonly limit?: number;
  readonly workspaceId?: string | null;
  readonly signal?: AbortSignal;
}

export async function getConversations(
  params: GetConversationsParams = {},
): Promise<ConversationsListResource> {
  const limit = params.limit ?? 20;
  return apiRequest(
    `/api/chat/conversations?limit=${encodeURIComponent(String(limit))}`,
    isConversationsListResource,
    {
      workspaceId: params.workspaceId,
      signal: params.signal,
    },
  );
}
