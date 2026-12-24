import { apiRequest } from '@/lib/api-client';
import {
  isConversationResource,
  type ConversationResource,
} from '../types/schema';

export interface CreateConversationParams {
  readonly title: string | null;
  readonly workspaceId?: string | null;
  readonly signal?: AbortSignal;
}

export async function createConversation(
  params: CreateConversationParams,
): Promise<ConversationResource> {
  return apiRequest('/api/chat/conversations', isConversationResource, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: params.title }),
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
