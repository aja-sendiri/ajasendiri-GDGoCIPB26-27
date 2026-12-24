import { isAuditLogs, type AuditLogs } from '@/features/settings/types/schema';
import { apiRequest } from '@/lib/api-client';

export async function getAuditLogs(workspaceId: string, signal: AbortSignal): Promise<AuditLogs> {
  return apiRequest('/api/audit-logs?limit=20', isAuditLogs, { signal, workspaceId });
}
