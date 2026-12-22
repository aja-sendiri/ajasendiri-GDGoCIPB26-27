import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  ContextAuditLogInputDto,
  ContextFileRowDto,
  ContextsRepository,
  CreateContextRecordInput,
  ListContextsQueryDto,
} from './contexts.dto.js';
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

export const supabaseContextsRepository: ContextsRepository = {
  async list(query: ListContextsQueryDto, userId: string): Promise<ContextFileRowDto[]> {
    const supabase = getSupabaseAdmin();
    let builder = supabase
      .from('context_files')
      .select(CONTEXT_FILE_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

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

  async findById(id: string, userId: string): Promise<ContextFileRowDto | null> {
    const supabase = getSupabaseAdmin();
    const builder = supabase
      .from('context_files')
      .select(CONTEXT_FILE_COLUMNS)
      .eq('id', id)
      .eq('user_id', userId);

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

  async deleteById(id: string, userId: string): Promise<boolean> {
    const supabase = getSupabaseAdmin();
    const builder = supabase
      .from('context_files')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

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
