import { isNullData } from '@/features/chat/types/schema';
import { apiRequest } from '@/lib/api-client';

export interface DeleteContextFileParams {
  readonly id: string;
  readonly workspaceId: string;
  readonly signal?: AbortSignal;
}

export async function deleteContextFile(params: DeleteContextFileParams): Promise<void> {
  await apiRequest(`/api/contexts/${encodeURIComponent(params.id)}`, isNullData, {
    method: 'DELETE',
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
