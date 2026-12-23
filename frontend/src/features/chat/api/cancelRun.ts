import { apiRequest } from '@/lib/api-client';
import {
  isAgentRunResource,
  type AgentRunResource,
} from '../types/schema';

export interface CancelRunParams {
  readonly runId: string;
  readonly workspaceId?: string | null;
  readonly signal?: AbortSignal;
}

export async function cancelRun(params: CancelRunParams): Promise<AgentRunResource> {
  const encodedRunId = encodeURIComponent(params.runId);
  return apiRequest(`/api/chat/runs/${encodedRunId}/cancel`, isAgentRunResource, {
    method: 'POST',
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
