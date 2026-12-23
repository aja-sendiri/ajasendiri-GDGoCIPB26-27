import { apiRequest } from '@/lib/api-client';
import {
  isEnqueueMessageResource,
  type EnqueueMessageResource,
} from '../types/schema';

export interface EnqueueMessageParams {
  readonly conversationId: string;
  readonly content: string;
  readonly idempotencyKey: string;
  readonly workspaceId?: string | null;
  readonly signal?: AbortSignal;
}

export async function enqueueMessage(
  params: EnqueueMessageParams,
): Promise<EnqueueMessageResource> {
  return apiRequest('/api/chat/messages', isEnqueueMessageResource, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      conversation_id: params.conversationId,
      content: params.content,
      idempotency_key: params.idempotencyKey,
    }),
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
