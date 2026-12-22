import { AppException } from '../../exceptions/app-exception.js';
import type {
  ContextFileRowDto,
  ContextsRepository,
  ListContextsQueryDto,
  RegisterContextDto,
  UploadContextDto,
} from './contexts.dto.js';
import { assertFileSignature, parseContextLocally } from './contexts.parser.js';
import { supabaseContextsRepository } from './contexts.repository.js';

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function buildContextStoragePath(
  userId: string,
  workspaceId: string | null,
  fileName: string,
): string {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'file';
  const workspaceSegment = workspaceId ?? 'default';
  return `${userId}/${workspaceSegment}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;
}

const UNSAFE_PATH_SEGMENT = /[\\%\u0000-\u001f\u007f]/;

export function isOwnedStoragePath(path: string, ownerId: string): boolean {
  const segments = path.split('/');
  return (
    segments.length >= 2 &&
    segments[0] === ownerId &&
    segments.every(
      (segment) =>
        segment !== '' && segment !== '.' && segment !== '..' && !UNSAFE_PATH_SEGMENT.test(segment),
    )
  );
}

export interface CreateContextOutcome {
  readonly row: ContextFileRowDto;
  readonly duplicateMatch: ContextFileRowDto | null;
}

export async function listContexts(
  query: ListContextsQueryDto,
  userId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<ContextFileRowDto[]> {
  return repo.list(query, userId);
}

export async function findContextById(
  id: string,
  userId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<ContextFileRowDto> {
  const row = await repo.findById(id, userId);
  if (row === null) {
    throw new AppException(404, 'Context file not found');
  }
  return row;
}

export async function registerContextFile(
  input: RegisterContextDto,
  userId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<CreateContextOutcome> {
  const ownerId = userId;
  if (input.storage_path !== null && !isOwnedStoragePath(input.storage_path, ownerId)) {
    throw new AppException(403, 'storage_path harus berada di folder milik Anda sendiri');
  }

  const duplicateMatch = await repo.findDuplicateByHash(
    input.content_hash,
    ownerId,
    input.workspace_id,
  );

  const isChatText = input.source_type === 'chat_text' && input.raw_text !== null;
  const row = await repo.create({
    user_id: ownerId,
    workspace_id: input.workspace_id,
    file_name: input.file_name,
    source_type: input.source_type,
    storage_path: input.storage_path,
    mime_type: input.mime_type,
    file_size: input.file_size,
    content_hash: input.content_hash,
    ai_status: isChatText ? 'completed' : 'pending',
    ai_extracted_json: isChatText
      ? {
          kind: 'chat_text',
          preview: input.raw_text!.slice(0, 1000),
          char_count: input.raw_text!.length,
        }
      : null,
    ai_confidence: isChatText ? 100 : null,
    error_message: null,
  });

  await repo.recordAuditLog({
    user_id: ownerId,
    entity_type: 'context_file',
    entity_id: row.id,
    event: 'context_file_registered',
    metadata: {
      file_name: row.file_name,
      source_type: row.source_type,
      is_duplicate: duplicateMatch !== null,
      duplicate_of_id: duplicateMatch?.id ?? null,
    },
  });

  return { row, duplicateMatch };
}

export async function uploadContextFile(
  input: UploadContextDto,
  userId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<CreateContextOutcome> {
  const ownerId = userId;
  assertFileSignature(input.source_type, input.file_name, input.bytes);

  const contentHash = await computeSha256Hex(input.bytes);
  const duplicateMatch = await repo.findDuplicateByHash(
    contentHash,
    ownerId,
    input.workspace_id,
  );

  const storagePath = buildContextStoragePath(
    ownerId,
    input.workspace_id,
    input.file_name,
  );

  await repo.uploadToStorage(storagePath, input.bytes, input.mime_type);

  const parsed = await parseContextLocally({
    sourceType: input.source_type,
    fileName: input.file_name,
    mimeType: input.mime_type,
    bytes: input.bytes,
  });

  const record = {
    user_id: ownerId,
    workspace_id: input.workspace_id,
    file_name: input.file_name,
    source_type: input.source_type,
    storage_path: storagePath,
    mime_type: input.mime_type,
    file_size: input.file_size,
    content_hash: contentHash,
    ai_status: parsed.aiStatus,
    ai_extracted_json: parsed.extractedJson,
    ai_confidence: parsed.confidence,
    error_message: parsed.errorMessage,
  };

  let row: ContextFileRowDto;
  try {
    row = await repo.create(record);
  } catch (error: unknown) {
    await repo.removeFromStorage(storagePath);
    throw error;
  }

  await repo.recordAuditLog({
    user_id: ownerId,
    entity_type: 'context_file',
    entity_id: row.id,
    event: 'context_file_uploaded',
    metadata: {
      file_name: row.file_name,
      source_type: row.source_type,
      ai_status: row.ai_status,
      is_duplicate: duplicateMatch !== null,
      duplicate_of_id: duplicateMatch?.id ?? null,
    },
  });

  return { row, duplicateMatch };
}

export async function deleteContextFile(
  id: string,
  userId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<void> {
  const existing = await repo.findById(id, userId);
  if (existing === null) {
    throw new AppException(404, 'Context file not found');
  }

  const deleted = await repo.deleteById(id, userId);
  if (!deleted) {
    throw new AppException(404, 'Context file not found');
  }

  if (existing.storage_path !== null && isOwnedStoragePath(existing.storage_path, userId)) {
    await repo.removeFromStorage(existing.storage_path);
  }

  await repo.recordAuditLog({
    user_id: existing.user_id,
    entity_type: 'context_file',
    entity_id: existing.id,
    event: 'context_file_deleted',
    metadata: {
      file_name: existing.file_name,
      storage_path: existing.storage_path,
    },
  });
}
