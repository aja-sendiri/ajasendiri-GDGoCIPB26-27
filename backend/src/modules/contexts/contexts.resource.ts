import type {
  ContextAiStatus,
  ContextFileRowDto,
  ContextSourceType,
} from './contexts.dto.js';

export interface ContextFileResource {
  readonly id: string;
  readonly workspace_id: string | null;
  readonly file_name: string;
  readonly source_type: ContextSourceType;
  readonly storage_path: string | null;
  readonly mime_type: string | null;
  readonly file_size: number | null;
  readonly content_hash: string;
  readonly ai_status: ContextAiStatus;
  readonly ai_extracted_json: Record<string, unknown> | null;
  readonly ai_confidence: number | null;
  readonly error_message: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ContextsListResource {
  readonly items: ContextFileResource[];
}

export interface ContextCreateResource {
  readonly item: ContextFileResource;
  readonly is_duplicate: boolean;
  readonly duplicate_warning: string | null;
  readonly duplicate_of_id: string | null;
}

function parseNumeric(value: number | string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toContextFileResource(row: ContextFileRowDto): ContextFileResource {
  return {
    id: row.id,
    workspace_id: row.workspace_id,
    file_name: row.file_name,
    source_type: row.source_type,
    storage_path: row.storage_path,
    mime_type: row.mime_type,
    file_size: parseNumeric(row.file_size),
    content_hash: row.content_hash,
    ai_status: row.ai_status,
    ai_extracted_json: row.ai_extracted_json,
    ai_confidence: parseNumeric(row.ai_confidence),
    error_message: row.error_message,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function toContextsListResource(
  rows: readonly ContextFileRowDto[],
): ContextsListResource {
  return {
    items: rows.map(toContextFileResource),
  };
}

export function toContextCreateResource(
  row: ContextFileRowDto,
  duplicateMatch: ContextFileRowDto | null,
): ContextCreateResource {
  const duplicateWarning =
    duplicateMatch === null
      ? null
      : `Berkas serupa "${duplicateMatch.file_name}" sudah pernah diunggah sebelumnya. Periksa dulu sebelum memproses ulang.`;

  return {
    item: toContextFileResource(row),
    is_duplicate: duplicateMatch !== null,
    duplicate_warning: duplicateWarning,
    duplicate_of_id: duplicateMatch?.id ?? null,
  };
}
