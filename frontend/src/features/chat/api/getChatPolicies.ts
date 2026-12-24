import { apiRequest } from '@/lib/api-client';
import {
  isWorkspacePoliciesList,
  type WorkspacePoliciesList,
} from '../types/schema';

export interface GetChatPoliciesParams {
  readonly workspaceId?: string | null;
  readonly signal?: AbortSignal;
}

export async function getChatPolicies(
  params: GetChatPoliciesParams = {},
): Promise<WorkspacePoliciesList> {
  return apiRequest('/api/chat/policies', isWorkspacePoliciesList, {
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
