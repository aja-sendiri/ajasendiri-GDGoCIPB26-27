import { apiRequest } from '@/lib/api-client';
import { isNullData } from '../types/schema';

export interface DeleteChatPolicyParams {
  readonly actionType: string;
  readonly workspaceId?: string | null;
  readonly signal?: AbortSignal;
}

export async function deleteChatPolicy(
  params: DeleteChatPolicyParams,
): Promise<null> {
  const encodedType = encodeURIComponent(params.actionType);
  return apiRequest(`/api/chat/policies/${encodedType}`, isNullData, {
    method: 'DELETE',
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
