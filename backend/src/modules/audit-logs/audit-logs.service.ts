import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type { AuditLogRowDto, AuditLogsRepository, ListAuditLogsQueryDto } from './audit-logs.dto.js';

const AUDIT_LOG_COLUMNS = 'id, user_id, entity_type, entity_id, event, metadata, created_at';

const auditLogRowsSchema = z.array(
  z.object({
    id: z.string(),
    user_id: z.string(),
    entity_type: z.string(),
    entity_id: z.string().nullable(),
    event: z.string(),
    metadata: z.record(z.string(), z.unknown()),
    created_at: z.string(),
  }),
);

function failQuery(action: string, message: string): never {
  console.error(`Failed to ${action}:`, message);
  throw new AppException(500, 'Terjadi kesalahan pada server. Silakan coba lagi.');
}

export const supabaseAuditLogsRepository: AuditLogsRepository = {
  async list(query, userId, workspaceId) {
    let builder = getSupabaseAdmin()
      .from('audit_logs')
      .select(AUDIT_LOG_COLUMNS)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(query.limit);

    if (query.entity_type !== undefined) {
      builder = builder.eq('entity_type', query.entity_type);
    }

    const { data, error } = await builder;
    if (error !== null) failQuery('list audit logs', error.message);

    const parsed = auditLogRowsSchema.safeParse(data ?? []);
    if (!parsed.success) {
      throw new AppException(500, 'Database rows for audit_logs failed validation');
    }
    return parsed.data;
  },
};

export async function listAuditLogs(
  query: ListAuditLogsQueryDto,
  userId: string,
  workspaceId: string,
  repo: AuditLogsRepository = supabaseAuditLogsRepository,
): Promise<AuditLogRowDto[]> {
  return repo.list(query, userId, workspaceId);
}
