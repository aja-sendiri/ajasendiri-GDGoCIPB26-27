import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type { getSupabaseAdmin } from '../../lib/supabase.js';
import type { ChatMessageRecord } from './agent/agent.dto.js';
import {
  chatMessageFileLinkRowSchema,
  contextFileSummaryRowSchema,
} from './chat.schemas.js';
import type { AttachedContextFileSummary } from './tools/file-context.dto.js';

type SupabaseAdminClient = ReturnType<typeof getSupabaseAdmin>;

export async function attachContextFilesToMessages(
  supabase: SupabaseAdminClient,
  userId: string,
  workspaceId: string,
  messages: ChatMessageRecord[],
): Promise<ChatMessageRecord[]> {
  if (messages.length === 0) {
    return messages;
  }

  const messageIds = messages.map((row) => row.id);
  const linksRes = await supabase
    .from('chat_message_files')
    .select('message_id, context_file_id')
    .eq('user_id', userId)
    .eq('workspace_id', workspaceId)
    .in('message_id', messageIds);

  if (linksRes.error !== null) {
    throw new AppException(500, 'Failed to load chat message attachments.');
  }

  const parsedLinks = z.array(chatMessageFileLinkRowSchema).safeParse(linksRes.data ?? []);
  if (!parsedLinks.success || parsedLinks.data.length === 0) {
    return messages;
  }

  const fileIds = Array.from(new Set(parsedLinks.data.map((link) => link.context_file_id)));
  const filesRes = await supabase
    .from('context_files')
    .select('id, file_name, mime_type, source_type, file_size')
    .eq('user_id', userId)
    .eq('workspace_id', workspaceId)
    .in('id', fileIds);

  if (filesRes.error !== null) {
    throw new AppException(500, 'Failed to load context file metadata.');
  }

  const parsedFiles = z.array(contextFileSummaryRowSchema).safeParse(filesRes.data ?? []);
  if (!parsedFiles.success) {
    return messages;
  }

  const filesById = new Map<string, AttachedContextFileSummary>();
  for (const file of parsedFiles.data) {
    const numericSize =
      file.file_size === null
        ? null
        : typeof file.file_size === 'number'
          ? file.file_size
          : Number(file.file_size);
    filesById.set(file.id, {
      id: file.id,
      file_name: file.file_name,
      mime_type: file.mime_type,
      source_type: file.source_type,
      size_bytes: numericSize !== null && Number.isFinite(numericSize) ? numericSize : null,
    });
  }

  const filesByMessageId = new Map<string, AttachedContextFileSummary[]>();
  for (const link of parsedLinks.data) {
    const summary = filesById.get(link.context_file_id);
    if (summary === undefined) {
      continue;
    }
    const list = filesByMessageId.get(link.message_id) ?? [];
    list.push(summary);
    filesByMessageId.set(link.message_id, list);
  }

  return messages.map((row) => ({
    ...row,
    context_files: filesByMessageId.get(row.id) ?? [],
  }));
}
