import type { ContextAiStatus, ContextSourceType } from '../../contexts/contexts.dto.js';

export interface AttachedContextFileSummary {
  readonly id: string;
  readonly file_name: string;
  readonly mime_type: string | null;
  readonly source_type: ContextSourceType;
  readonly size_bytes: number | null;
}

export interface AttachedContextFileDetail extends AttachedContextFileSummary {
  readonly storage_path: string | null;
  readonly ai_status: ContextAiStatus;
  readonly ai_extracted_json: Record<string, unknown> | null;
  readonly error_message: string | null;
}

export interface FileContextRepository {
  listAttachedFiles(
    userId: string,
    workspaceId: string,
    conversationId: string,
  ): Promise<AttachedContextFileSummary[]>;
  findAttachedFile(
    contextFileId: string,
    userId: string,
    workspaceId: string,
    conversationId: string,
  ): Promise<AttachedContextFileDetail | null>;
  downloadTextFromStorage?(
    storagePath: string,
    maxBytes: number,
  ): Promise<string | null>;
}
