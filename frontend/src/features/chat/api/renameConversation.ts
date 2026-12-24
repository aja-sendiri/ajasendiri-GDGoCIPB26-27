import { apiRequest } from '@/lib/api-client';
import {
  isConversationResource,
  type ConversationResource,
} from '../types/schema';

export interface RenameConversationParams {
  readonly conversationId: string;
  readonly title: string;
  readonly workspaceId?: string | null;
  readonly signal?: AbortSignal;
}

export async function renameConversation(
  params: RenameConversationParams,
): Promise<ConversationResource> {
  return apiRequest(
    `/api/chat/conversations/${encodeURIComponent(params.conversationId)}`,
    isConversationResource,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: params.title.trim() }),
      workspaceId: params.workspaceId,
      signal: params.signal,
    },
  );
}
