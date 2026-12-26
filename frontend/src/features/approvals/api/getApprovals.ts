import { apiRequest } from '@/lib/api-client';
import { isApprovalsResponse } from '../types/schema';
import type {
  ApprovalActionType,
  ApprovalStatus,
  ApprovalsResponse,
} from '../types/schema';

export interface GetApprovalsParams {
  readonly status?: ApprovalStatus | undefined;
  readonly action_type?: ApprovalActionType | undefined;
  readonly q?: string | undefined;
  readonly limit?: number | undefined;
  readonly offset?: number | undefined;
}

export function buildApprovalsQueryString(params?: GetApprovalsParams): string {
  if (params === undefined) {
    return '';
  }

  const searchParams = new URLSearchParams();
  if (params.status !== undefined) {
    searchParams.set('status', params.status);
  }
  if (params.action_type !== undefined) {
    searchParams.set('action_type', params.action_type);
  }
  if (params.q !== undefined && params.q.trim() !== '') {
    searchParams.set('q', params.q.trim());
  }
  if (params.limit !== undefined) {
    searchParams.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    searchParams.set('offset', String(params.offset));
  }

  const query = searchParams.toString();
  return query === '' ? '' : `?${query}`;
}

export interface GetApprovalsOptions {
  readonly silent?: boolean | undefined;
}

export async function getApprovals(
  signal?: AbortSignal,
  workspaceId?: string | null,
  params?: GetApprovalsParams,
  options?: GetApprovalsOptions,
): Promise<ApprovalsResponse> {
  const queryString = buildApprovalsQueryString(params);
  return apiRequest(`/api/approvals${queryString}`, isApprovalsResponse, {
    ...(signal !== undefined ? { signal } : {}),
    ...(workspaceId !== undefined ? { workspaceId } : {}),
    ...(options?.silent === true ? { silent: true } : {}),
  });
}
