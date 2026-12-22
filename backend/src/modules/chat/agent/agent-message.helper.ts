import { AppException } from '../../../exceptions/app-exception.js';
import { isUniqueViolation } from '../../../lib/db-helpers.js';
import { MESSAGE_COLUMNS, messageRowSchema } from '../chat.schemas.js';
import type { ChatMessageRecord, SaveAssistantMessageInput } from './agent.dto.js';

export interface AssistantMessageClient {
  from(table: string): {
    insert(value: Record<string, unknown>): {
      select(columns: string): {
        single(): Promise<{ data: unknown; error: { readonly code?: string } | null }>;
      };
    };
    select(columns: string): {
      eq(column: string, value: string): {
        eq(column: string, value: string): {
          eq(column: string, value: string): {
            single(): Promise<{ data: unknown; error: { readonly code?: string } | null }>;
          };
        };
      };
    };
  };
}

export async function saveAssistantMessageWithClient(
  supabase: AssistantMessageClient,
  input: SaveAssistantMessageInput,
): Promise<ChatMessageRecord> {
  const { data, error } = await supabase
    .from('chat_messages')
    .insert({
      conversation_id: input.conversation_id,
      user_id: input.user_id,
      workspace_id: input.workspace_id,
      role: 'assistant',
      content: input.content,
      parts: input.parts,
      metadata: input.metadata,
      idempotency_key: input.idempotency_key,
    })
    .select(MESSAGE_COLUMNS)
    .single();

  if (error !== null) {
    if (isUniqueViolation(error)) {
      const existing = await supabase
        .from('chat_messages')
        .select(MESSAGE_COLUMNS)
        .eq('user_id', input.user_id)
        .eq('workspace_id', input.workspace_id)
        .eq('idempotency_key', input.idempotency_key)
        .single();

      if (existing.error !== null) {
        throw new AppException(500, 'Failed to load existing assistant message.');
      }

      const existingParsed = messageRowSchema.safeParse(existing.data);
      if (!existingParsed.success) {
        throw new AppException(500, 'Database row for chat_messages failed validation.');
      }
      return existingParsed.data;
    }
    throw new AppException(500, 'Failed to save assistant message.');
  }

  const parsed = messageRowSchema.safeParse(data);
  if (!parsed.success) {
    throw new AppException(500, 'Database row for chat_messages failed validation.');
  }
  return parsed.data;
}
