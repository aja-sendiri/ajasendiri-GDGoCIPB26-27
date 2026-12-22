import type { AuditLogRowDto } from './audit-logs.dto.js';

export interface AuditLogResource {
  readonly id: string;
  readonly entity_type: string;
  readonly entity_id: string | null;
  readonly event: string;
  readonly metadata: Record<string, unknown>;
  readonly created_at: string;
}

export interface AuditLogsListResource {
  readonly items: AuditLogResource[];
}

export function toAuditLogResource(row: AuditLogRowDto): AuditLogResource {
  return {
    id: row.id,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    event: row.event,
    metadata: row.metadata,
    created_at: row.created_at,
  };
}

export function toAuditLogsListResource(rows: readonly AuditLogRowDto[]): AuditLogsListResource {
  return { items: rows.map(toAuditLogResource) };
}
