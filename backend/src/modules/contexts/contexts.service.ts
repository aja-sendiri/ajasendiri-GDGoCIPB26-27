import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  ContextAuditLogInputDto,
  ContextFileRowDto,
  ContextsRepository,
  CreateContextRecordInput,
  ListContextsQueryDto,
  RegisterContextDto,
  UploadContextDto,
} from './contexts.dto.js';
import { parseContextLocally } from './contexts.parser.js';
import { contextAiStatusSchema, contextSourceTypeSchema } from './contexts.request.js';

const CONTEXT_FILES_BUCKET = 'context-files';

const CONTEXT_FILE_COLUMNS =
  'id, user_id, workspace_id, file_name, source_type, storage_path, mime_type, file_size, content_hash, ai_status, ai_extracted_json, ai_confidence, error_message, created_at, updated_at';

const contextFileRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  workspace_id: z.string().nullable(),
  file_name: z.string(),
  source_type: contextSourceTypeSchema,
  storage_path: z.string().nullable(),
  mime_type: z.string().nullable(),
  file_size: z.union([z.number(), z.string()]).nullable(),
  content_hash: z.string(),
  ai_status: contextAiStatusSchema,
  ai_extracted_json: z.record(z.string(), z.unknown()).nullable(),
  ai_confidence: z.union([z.number(), z.string()]).nullable(),
  error_message: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

const contextFileRowsSchema = z.array(contextFileRowSchema);

const profileIdRowSchema = z.object({
  id: z.string(),
});

function parseRow(raw: unknown): ContextFileRowDto {
  const parsed = contextFileRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Database row for context_files failed validation');
  }
  return parsed.data;
}

function parseRows(raw: unknown): ContextFileRowDto[] {
  const parsed = contextFileRowsSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Database rows for context_files failed validation');
  }
  return parsed.data;
}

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

export const supabaseContextsRepository: ContextsRepository = {
  async list(query: ListContextsQueryDto, userId: string | null): Promise<ContextFileRowDto[]> {
    const supabase = getSupabaseAdmin();
    let builder = supabase
      .from('context_files')
      .select(CONTEXT_FILE_COLUMNS)
      .order('created_at', { ascending: false });

    if (userId !== null) {
      builder = builder.eq('user_id', userId);
    }

    if (query.workspace_id !== undefined) {
      builder = builder.eq('workspace_id', query.workspace_id);
    }

    if (query.source_type !== undefined) {
      builder = builder.eq('source_type', query.source_type);
    }

    if (query.ai_status !== undefined) {
      builder = builder.eq('ai_status', query.ai_status);
    }

    const { data, error } = await builder;
    if (error !== null) {
      throw new AppException(500, error.message);
    }

    return parseRows(data ?? []);
  },

  async findById(id: string, userId: string | null): Promise<ContextFileRowDto | null> {
    const supabase = getSupabaseAdmin();
    let builder = supabase
      .from('context_files')
      .select(CONTEXT_FILE_COLUMNS)
      .eq('id', id);

    if (userId !== null) {
      builder = builder.eq('user_id', userId);
    }

    const { data, error } = await builder.maybeSingle();
    if (error !== null) {
      throw new AppException(500, error.message);
    }

    if (data === null) {
      return null;
    }

    return parseRow(data);
  },

  async findDuplicateByHash(
    contentHash: string,
    userId: string,
    workspaceId: string | null,
  ): Promise<ContextFileRowDto | null> {
    const supabase = getSupabaseAdmin();
    let builder = supabase
      .from('context_files')
      .select(CONTEXT_FILE_COLUMNS)
      .eq('user_id', userId)
      .eq('content_hash', contentHash)
      .order('created_at', { ascending: false })
      .limit(1);

    if (workspaceId !== null) {
      builder = builder.eq('workspace_id', workspaceId);
    }

    const { data, error } = await builder.maybeSingle();
    if (error !== null) {
      throw new AppException(500, error.message);
    }

    if (data === null) {
      return null;
    }

    return parseRow(data);
  },

  async findDefaultUserId(): Promise<string | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('profiles')
      .select('id')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, error.message);
    }

    if (data === null) {
      return null;
    }

    const parsed = profileIdRowSchema.safeParse(data);
    if (!parsed.success) {
      throw new AppException(500, 'Database row for profiles failed validation');
    }

    return parsed.data.id;
  },

  async create(input: CreateContextRecordInput): Promise<ContextFileRowDto> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('context_files')
      .insert(input)
      .select(CONTEXT_FILE_COLUMNS)
      .single();

    if (error !== null) {
      throw new AppException(500, error.message);
    }

    return parseRow(data);
  },

  async deleteById(id: string, userId: string | null): Promise<boolean> {
    const supabase = getSupabaseAdmin();
    let builder = supabase.from('context_files').delete().eq('id', id);

    if (userId !== null) {
      builder = builder.eq('user_id', userId);
    }

    const { data, error } = await builder.select('id');
    if (error !== null) {
      throw new AppException(500, error.message);
    }

    return Array.isArray(data) && data.length > 0;
  },

  async uploadToStorage(path: string, bytes: Uint8Array, mimeType: string): Promise<void> {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.storage
      .from(CONTEXT_FILES_BUCKET)
      .upload(path, bytes, {
        contentType: mimeType,
        upsert: false,
      });

    if (error !== null) {
      throw new AppException(500, `Storage upload failed: ${error.message}`);
    }
  },

  async removeFromStorage(path: string): Promise<void> {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.storage.from(CONTEXT_FILES_BUCKET).remove([path]);
    if (error !== null) {
      console.error('Failed to remove file from storage:', error.message);
    }
  },

  async recordAuditLog(entry: ContextAuditLogInputDto): Promise<void> {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from('audit_logs').insert(entry);
    if (error !== null) {
      console.error('Failed to write audit log:', error.message);
    }
  },
};

export interface CreateContextOutcome {
  readonly row: ContextFileRowDto;
  readonly duplicateMatch: ContextFileRowDto | null;
}

export async function listContexts(
  query: ListContextsQueryDto,
  userId: string | null,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<ContextFileRowDto[]> {
  return repo.list(query, userId);
}

export async function findContextById(
  id: string,
  userId: string | null,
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
  userId: string | null,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<CreateContextOutcome> {
  const ownerId = userId ?? (await repo.findDefaultUserId());
  if (ownerId === null) {
    throw new AppException(400, 'No user profile found to own this context file');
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
  userId: string | null,
  repo: ContextsRepository = supabaseContextsRepository,
): Promise<CreateContextOutcome> {
  const ownerId = userId ?? (await repo.findDefaultUserId());
  if (ownerId === null) {
    throw new AppException(400, 'No user profile found to own this context file');
  }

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

  const row = await repo.create({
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
  });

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
  userId: string | null,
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

  if (existing.storage_path !== null) {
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
