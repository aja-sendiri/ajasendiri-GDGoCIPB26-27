import { z } from 'zod';
import { AppException } from '../../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../../lib/supabase.js';
import { contextAiStatusSchema, contextSourceTypeSchema } from '../../contexts/contexts.request.js';
import type {
  AttachedContextFileDetail,
  AttachedContextFileSummary,
  FileContextRepository,
} from './file-context.dto.js';

const CONTEXT_FILES_BUCKET = 'context-files';

const linkRowSchema = z.object({
  context_file_id: z.string(),
});

const messageIdRowSchema = z.object({
  id: z.string(),
});

const fileSummaryRowSchema = z.object({
  id: z.string(),
  file_name: z.string(),
  mime_type: z.string().nullable(),
  source_type: contextSourceTypeSchema,
  file_size: z.union([z.number(), z.string()]).nullable(),
});

const fileDetailRowSchema = fileSummaryRowSchema.extend({
  storage_path: z.string().nullable(),
  ai_status: contextAiStatusSchema,
  ai_extracted_json: z.record(z.string(), z.unknown()).nullable(),
  error_message: z.string().nullable(),
});

function parseFileSize(value: number | string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

async function listAttachedFileIdsForConversation(
  userId: string,
  workspaceId: string,
  conversationId: string,
): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const messagesRes = await supabase
    .from('chat_messages')
    .select('id')
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .eq('workspace_id', workspaceId);

  if (messagesRes.error !== null) {
    throw new AppException(500, 'Failed to load conversation messages for files.');
  }

  const parsedMsgs = z.array(messageIdRowSchema).safeParse(messagesRes.data ?? []);
  if (!parsedMsgs.success || parsedMsgs.data.length === 0) {
    return [];
  }

  const messageIds = parsedMsgs.data.map((row) => row.id);
  const linksRes = await supabase
    .from('chat_message_files')
    .select('context_file_id')
    .eq('user_id', userId)
    .eq('workspace_id', workspaceId)
    .in('message_id', messageIds);

  if (linksRes.error !== null) {
    throw new AppException(500, 'Failed to load attached context file links.');
  }

  const parsedLinks = z.array(linkRowSchema).safeParse(linksRes.data ?? []);
  if (!parsedLinks.success) {
    return [];
  }

  return Array.from(new Set(parsedLinks.data.map((row) => row.context_file_id)));
}

export function createSupabaseFileContextRepository(): FileContextRepository {
  return {
    async listAttachedFiles(userId, workspaceId, conversationId): Promise<AttachedContextFileSummary[]> {
      const fileIds = await listAttachedFileIdsForConversation(userId, workspaceId, conversationId);
      if (fileIds.length === 0) {
        return [];
      }

      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('context_files')
        .select('id, file_name, mime_type, source_type, file_size')
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .in('id', fileIds);

      if (error !== null) {
        throw new AppException(500, 'Failed to load attached context files.');
      }

      const parsed = z.array(fileSummaryRowSchema).safeParse(data ?? []);
      if (!parsed.success) {
        throw new AppException(500, 'Database rows for context_files failed validation.');
      }

      return parsed.data.map((row) => ({
        id: row.id,
        file_name: row.file_name,
        mime_type: row.mime_type,
        source_type: row.source_type,
        size_bytes: parseFileSize(row.file_size),
      }));
    },

    async findAttachedFile(
      contextFileId,
      userId,
      workspaceId,
      conversationId,
    ): Promise<AttachedContextFileDetail | null> {
      const fileIds = await listAttachedFileIdsForConversation(userId, workspaceId, conversationId);
      if (!fileIds.includes(contextFileId)) {
        return null;
      }

      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('context_files')
        .select(
          'id, file_name, mime_type, source_type, file_size, storage_path, ai_status, ai_extracted_json, error_message',
        )
        .eq('id', contextFileId)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .maybeSingle();

      if (error !== null) {
        throw new AppException(500, 'Failed to load context file detail.');
      }
      if (data === null) {
        return null;
      }

      const parsed = fileDetailRowSchema.safeParse(data);
      if (!parsed.success) {
        throw new AppException(500, 'Database row for context_files failed validation.');
      }

      return {
        id: parsed.data.id,
        file_name: parsed.data.file_name,
        mime_type: parsed.data.mime_type,
        source_type: parsed.data.source_type,
        size_bytes: parseFileSize(parsed.data.file_size),
        storage_path: parsed.data.storage_path,
        ai_status: parsed.data.ai_status,
        ai_extracted_json: parsed.data.ai_extracted_json,
        error_message: parsed.data.error_message,
      };
    },

    async downloadTextFromStorage(storagePath, maxBytes): Promise<string | null> {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase.storage
        .from(CONTEXT_FILES_BUCKET)
        .download(storagePath);

      if (error !== null || data === null) {
        return null;
      }

      const buffer = new Uint8Array(await data.arrayBuffer());
      const bounded = buffer.subarray(0, Math.max(0, maxBytes));
      if (bounded.includes(0)) {
        return null;
      }

      return new TextDecoder('utf-8').decode(bounded);
    },
  };
}
