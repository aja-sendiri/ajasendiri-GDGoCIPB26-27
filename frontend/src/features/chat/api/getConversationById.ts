import { apiRequest } from '@/lib/api-client';
import {
  isConversationDetailResource,
  type ConversationDetailResource,
} from '../types/schema';

export interface GetConversationByIdParams {
  readonly id: string;
  readonly limit?: number;
  readonly workspaceId?: string | null;
  readonly signal?: AbortSignal;
}

export async function getConversationById(
  params: GetConversationByIdParams,
): Promise<ConversationDetailResource> {
  const limit = params.limit ?? 50;
  const encodedId = encodeURIComponent(params.id);
  return apiRequest(
    `/api/chat/conversations/${encodedId}?limit=${encodeURIComponent(String(limit))}`,
    isConversationDetailResource,
    {
      workspaceId: params.workspaceId,
      signal: params.signal,
    },
  );
}
