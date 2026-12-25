import { AppException } from '../../exceptions/app-exception.js';
import type {
  ContextDownloadDto,
  ContextFileRowDto,
  ContextsListWithMetaDto,
  ContextsRepository,
  ListContextsQueryDto,
  RegisterContextDto,
  UploadContextDto,
} from './contexts.dto.js';
import { assertFileSignature, parseContextLocally } from './contexts.parser.js';
import { supabaseContextsRepository } from './contexts.repository.js';
import { SIGNED_DOWNLOAD_TTL_SECONDS } from './contexts.request.js';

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
  workspaceId: string,
  fileName: string,
): string {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'file';
  return `${userId}/${workspaceId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;
}

const UNSAFE_PATH_SEGMENT = /[\\%\u0000-\u001f\u007f]/;

export function isOwnedStoragePath(
  path: string,
  ownerId: string,
  workspaceId?: string,
): boolean {
  const segments = path.split('/');
  if (segments.length < 2 || segments[0] !== ownerId) {
    return false;
  }
  if (workspaceId !== undefined && (segments.length < 3 || segments[1] !== workspaceId)) {
    return false;
  }
  return segments.every(
    (segment) =>
      segment !== '' && segment !== '.' && segment !== '..' && !UNSAFE_PATH_SEGMENT.test(segment),
  );
}

function assertMatchingWorkspaceId(
  requestedWorkspaceId: string | null | undefined,
  activeWorkspaceId: string,
): void {
  if (
    requestedWorkspaceId !== undefined &&
    requestedWorkspaceId !== null &&
    requestedWorkspaceId !== activeWorkspaceId
  ) {
    throw new AppException(
      400,
      'workspace_id pada permintaan tidak cocok dengan header X-Workspace-Id.',
    );
  }
}

export interface CreateContextOutcome {
  readonly row: ContextFileRowDto;
  readonly duplicateMatch: ContextFileRowDto | null;
}

export async function listContexts(
  query: ListContextsQueryDto,
  userId: string,
  workspaceId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<ContextFileRowDto[]> {
  assertMatchingWorkspaceId(query.workspace_id, workspaceId);
  return repo.list(query, userId, workspaceId);
}

export async function listContextsWithMeta(
  query: ListContextsQueryDto,
  userId: string,
  workspaceId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<ContextsListWithMetaDto> {
  assertMatchingWorkspaceId(query.workspace_id, workspaceId);
  return repo.listWithMeta(query, userId, workspaceId);
}

export function sanitizeDownloadFileName(fileName: string): string {
  const cleaned = fileName
    .replace(/[\u0000-\u001f\u007f"'\\/;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  return cleaned === '' ? 'file' : cleaned;
}

export async function getContextDownloadUrl(
  id: string,
  userId: string,
  workspaceId: string,
  repo: ContextsRepository = supabaseContextsRepository,
  options?: DeleteContextOptions,
): Promise<ContextDownloadDto> {
  const existing = await repo.findById(id, userId, workspaceId);
  if (existing === null) {
    throw new AppException(404, 'File tidak ditemukan.');
  }
  if (existing.storage_path === null || existing.storage_path.trim() === '') {
    throw new AppException(404, 'File ini tidak memiliki objek unduhan.');
  }
  const allowLegacyDefault = options?.isDefaultWorkspace === true;
  if (
    !isDeletableContextStoragePath(
      existing.storage_path,
      userId,
      workspaceId,
      allowLegacyDefault,
    )
  ) {
    throw new AppException(403, 'Akses unduhan berkas ditolak.');
  }

  const safeFileName = sanitizeDownloadFileName(existing.file_name);
  const signedUrl = await repo.createSignedDownloadUrl(
    existing.storage_path,
    SIGNED_DOWNLOAD_TTL_SECONDS,
    safeFileName,
  );
  if (signedUrl === null) {
    throw new AppException(500, 'Gagal membuat tautan unduhan file.');
  }

  return {
    url: signedUrl,
    expires_in: SIGNED_DOWNLOAD_TTL_SECONDS,
    file_name: safeFileName,
  };
}

export async function findContextById(
  id: string,
  userId: string,
  workspaceId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<ContextFileRowDto> {
  const row = await repo.findById(id, userId, workspaceId);
  if (row === null) {
    throw new AppException(404, 'Context file not found');
  }
  return row;
}

export async function registerContextFile(
  input: RegisterContextDto,
  userId: string,
  workspaceId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<CreateContextOutcome> {
  assertMatchingWorkspaceId(input.workspace_id, workspaceId);
  if (
    input.storage_path !== null &&
    !isOwnedStoragePath(input.storage_path, userId, workspaceId)
  ) {
    throw new AppException(403, 'storage_path harus berada di folder workspace milik Anda sendiri');
  }

  const scope = input.scope ?? 'library';
  const duplicateMatch = await repo.findDuplicateByHash(input.content_hash, userId, workspaceId, scope);

  const isChatText = input.source_type === 'chat_text' && input.raw_text !== null;
  const row = await repo.create({
    user_id: userId,
    workspace_id: workspaceId,
    file_name: input.file_name,
    source_type: input.source_type,
    storage_path: input.storage_path,
    mime_type: input.mime_type,
    file_size: input.file_size,
    content_hash: input.content_hash,
    scope,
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
    user_id: userId,
    workspace_id: workspaceId,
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
  workspaceId: string,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<CreateContextOutcome> {
  assertMatchingWorkspaceId(input.workspace_id, workspaceId);
  assertFileSignature(input.source_type, input.file_name, input.bytes);

  const contentHash = await computeSha256Hex(input.bytes);
  const scope = input.scope ?? 'library';
  const duplicateMatch = await repo.findDuplicateByHash(contentHash, userId, workspaceId, scope);

  const storagePath = buildContextStoragePath(userId, workspaceId, input.file_name);

  await repo.uploadToStorage(storagePath, input.bytes, input.mime_type);

  const parsed = await parseContextLocally({
    sourceType: input.source_type,
    fileName: input.file_name,
    mimeType: input.mime_type,
    bytes: input.bytes,
  });

  const record = {
    user_id: userId,
    workspace_id: workspaceId,
    file_name: input.file_name,
    source_type: input.source_type,
    storage_path: storagePath,
    mime_type: input.mime_type,
    file_size: input.file_size,
    content_hash: contentHash,
    scope,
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
    user_id: userId,
    workspace_id: workspaceId,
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

export function isDeletableContextStoragePath(
  path: string,
  ownerId: string,
  workspaceId: string,
  allowLegacyDefault = false,
): boolean {
  if (isOwnedStoragePath(path, ownerId, workspaceId)) {
    return true;
  }
  return allowLegacyDefault && isOwnedStoragePath(path, ownerId, 'default');
}

export interface DeleteContextOptions {
  readonly isDefaultWorkspace?: boolean | undefined;
}

export async function deleteContextFile(
  id: string,
  userId: string,
  workspaceId: string,
  repo: ContextsRepository = supabaseContextsRepository,
  options?: DeleteContextOptions,
): Promise<void> {
  const existing = await repo.findById(id, userId, workspaceId);
  if (existing === null) {
    throw new AppException(404, 'Context file not found');
  }

  const deleted = await repo.deleteById(id, userId, workspaceId);
  if (!deleted) {
    throw new AppException(404, 'Context file not found');
  }

  const allowLegacyDefault = options?.isDefaultWorkspace === true;
  if (
    existing.storage_path !== null &&
    isDeletableContextStoragePath(
      existing.storage_path,
      userId,
      workspaceId,
      allowLegacyDefault,
    )
  ) {
    await repo.removeFromStorage(existing.storage_path);
  }

  await repo.recordAuditLog({
    user_id: existing.user_id,
    workspace_id: existing.workspace_id,
    entity_type: 'context_file',
    entity_id: existing.id,
    event: 'context_file_deleted',
    metadata: {
      file_name: existing.file_name,
      storage_path: existing.storage_path,
    },
  });
}
