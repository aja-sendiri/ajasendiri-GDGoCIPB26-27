export type ContextSourceType =
  | 'xlsx'
  | 'pdf'
  | 'image'
  | 'zip'
  | 'chat_text';

export type ContextFileScope = 'library' | 'chat';

export type ContextAiStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed';

export interface ContextIdParamDto {
  readonly id: string;
}

export interface ListContextsQueryDto {
  readonly workspace_id?: string | undefined;
  readonly source_type?: ContextSourceType | undefined;
  readonly ai_status?: ContextAiStatus | undefined;
  readonly scope?: ContextFileScope | undefined;
  readonly q?: string | undefined;
  readonly limit?: number | undefined;
  readonly offset?: number | undefined;
}

export interface ContextsListWithMetaDto {
  readonly rows: ContextFileRowDto[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

export interface ContextDownloadDto {
  readonly url: string;
  readonly expires_in: number;
  readonly file_name: string;
}

export interface RegisterContextDto {
  readonly workspace_id: string | null;
  readonly file_name: string;
  readonly source_type: ContextSourceType;
  readonly storage_path: string | null;
  readonly mime_type: string | null;
  readonly file_size: number | null;
  readonly content_hash: string;
  readonly raw_text: string | null;
  readonly scope?: ContextFileScope | undefined;
}

export interface UploadContextDto {
  readonly workspace_id: string | null;
  readonly file_name: string;
  readonly mime_type: string;
  readonly file_size: number;
  readonly source_type: ContextSourceType;
  readonly scope?: ContextFileScope | undefined;
  readonly bytes: Uint8Array;
}

export interface CreateContextRecordInput {
  readonly user_id: string;
  readonly workspace_id: string;
  readonly file_name: string;
  readonly source_type: ContextSourceType;
  readonly storage_path: string | null;
  readonly mime_type: string | null;
  readonly file_size: number | null;
  readonly content_hash: string;
  readonly scope?: ContextFileScope | undefined;
  readonly ai_status: ContextAiStatus;
  readonly ai_extracted_json: Record<string, unknown> | null;
  readonly ai_confidence: number | null;
  readonly error_message: string | null;
}

export interface ContextFileRowDto {
  readonly id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly file_name: string;
  readonly source_type: ContextSourceType;
  readonly storage_path: string | null;
  readonly mime_type: string | null;
  readonly file_size: number | string | null;
  readonly content_hash: string;
  readonly scope?: ContextFileScope | undefined;
  readonly ai_status: ContextAiStatus;
  readonly ai_extracted_json: Record<string, unknown> | null;
  readonly ai_confidence: number | string | null;
  readonly error_message: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ContextAuditLogInputDto {
  readonly user_id: string;
  readonly workspace_id: string;
  readonly entity_type: string;
  readonly entity_id: string;
  readonly event: string;
  readonly metadata: Record<string, unknown>;
}

export interface ContextsRepository {
  list(
    query: ListContextsQueryDto,
    userId: string,
    workspaceId: string,
  ): Promise<ContextFileRowDto[]>;
  listWithMeta(
    query: ListContextsQueryDto,
    userId: string,
    workspaceId: string,
  ): Promise<ContextsListWithMetaDto>;
  findById(
    id: string,
    userId: string,
    workspaceId: string,
  ): Promise<ContextFileRowDto | null>;
  findDuplicateByHash(
    contentHash: string,
    userId: string,
    workspaceId: string,
    scope?: ContextFileScope,
  ): Promise<ContextFileRowDto | null>;
  create(input: CreateContextRecordInput): Promise<ContextFileRowDto>;
  deleteById(id: string, userId: string, workspaceId: string): Promise<boolean>;
  uploadToStorage(path: string, bytes: Uint8Array, mimeType: string): Promise<void>;
  removeFromStorage(path: string): Promise<void>;
  createSignedDownloadUrl(
    path: string,
    expiresInSeconds: number,
    downloadFileName: string,
  ): Promise<string | null>;
  recordAuditLog(entry: ContextAuditLogInputDto): Promise<void>;
}
