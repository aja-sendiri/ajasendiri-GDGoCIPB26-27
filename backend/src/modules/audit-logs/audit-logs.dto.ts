export interface ListAuditLogsQueryDto {
  readonly entity_type?: string | undefined;
  readonly limit: number;
}

export interface AuditLogRowDto {
  readonly id: string;
  readonly user_id: string;
  readonly entity_type: string;
  readonly entity_id: string | null;
  readonly event: string;
  readonly metadata: Record<string, unknown>;
  readonly created_at: string;
}

export interface AuditLogsRepository {
  list(query: ListAuditLogsQueryDto, userId: string, workspaceId: string): Promise<AuditLogRowDto[]>;
}
