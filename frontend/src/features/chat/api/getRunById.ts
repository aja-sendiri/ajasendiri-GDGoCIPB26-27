import { apiRequest } from '@/lib/api-client';
import {
  isRunDetailResource,
  type RunDetailResource,
} from '../types/schema';

export interface GetRunByIdParams {
  readonly runId: string;
  readonly workspaceId?: string | null;
  readonly signal?: AbortSignal;
}

export async function getRunById(
  params: GetRunByIdParams,
): Promise<RunDetailResource> {
  const encodedRunId = encodeURIComponent(params.runId);
  return apiRequest(`/api/chat/runs/${encodedRunId}`, isRunDetailResource, {
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
