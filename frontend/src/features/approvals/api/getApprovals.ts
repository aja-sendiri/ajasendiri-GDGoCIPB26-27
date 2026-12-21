import { apiRequest } from '@/lib/api-client';
import { isApprovalsResponse } from '../types/schema';
import type { ApprovalsResponse } from '../types/schema';

export async function getApprovals(signal?: AbortSignal): Promise<ApprovalsResponse> {
  return apiRequest(
    '/api/approvals',
    isApprovalsResponse,
    signal !== undefined ? { signal } : undefined,
  );
}
