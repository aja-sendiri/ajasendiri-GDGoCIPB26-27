import { z } from 'zod';
import { AppException } from '../../../exceptions/app-exception.js';
import { isUniqueViolation } from '../../../lib/db-helpers.js';
import { getSupabaseAdmin } from '../../../lib/supabase.js';
import {
  AGENT_RUN_COLUMNS,
  EVENT_COLUMNS,
  MESSAGE_COLUMNS,
  TOOL_CALL_COLUMNS,
  agentRunRowSchema,
  agentRunStatusSchema,
  eventRowSchema,
  messageRowSchema,
  toolCallRowSchema,
} from '../chat.schemas.js';
import type {
  AgentRunRepository,
  ChatMessageRecord,
  SaveAssistantMessageInput,
} from './agent.dto.js';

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
          single(): Promise<{ data: unknown; error: { readonly code?: string } | null }>;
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

export function createSupabaseAgentRunRepository(): AgentRunRepository {
  return {
    async findRunById(runId, userId) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .select(AGENT_RUN_COLUMNS)
        .eq('id', runId)
        .eq('user_id', userId)
        .maybeSingle();

      if (error !== null) {
        throw new AppException(500, 'Failed to read agent run.');
      }
      if (data === null) {
        return null;
      }

      const parsed = agentRunRowSchema.safeParse(data);
      if (!parsed.success) {
        throw new AppException(500, 'Database row for agent_runs failed validation.');
      }
      return parsed.data;
    },

    async claimRun(runId, userId, provider, model, allowReclaimRunning = false) {
      const supabase = getSupabaseAdmin();
      const allowedStatuses = allowReclaimRunning ? ['queued', 'running'] : ['queued'];
      const { data, error } = await supabase
        .from('agent_runs')
        .update({
          status: 'running',
          provider,
          model,
          started_at: new Date().toISOString(),
        })
        .eq('id', runId)
        .eq('user_id', userId)
        .in('status', allowedStatuses)
        .select(AGENT_RUN_COLUMNS)
        .maybeSingle();

      if (error !== null) {
        throw new AppException(500, 'Failed to claim agent run.');
      }
      if (data === null) {
        return null;
      }

      const parsed = agentRunRowSchema.safeParse(data);
      if (!parsed.success) {
        throw new AppException(500, 'Database row for agent_runs failed validation.');
      }
      return parsed.data;
    },

    async resetRunToQueued(runId, userId) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .update({ status: 'queued' })
        .eq('id', runId)
        .eq('user_id', userId)
        .eq('status', 'running')
        .select('id');

      if (error !== null) {
        throw new AppException(500, 'Failed to reset agent run to queued.');
      }
      return Array.isArray(data) && data.length > 0;
    },

    async isRunCancelled(runId, userId) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .select('status')
        .eq('id', runId)
        .eq('user_id', userId)
        .maybeSingle();

      if (error !== null || data === null) {
        return false;
      }

      const statusParsed = z.object({ status: agentRunStatusSchema }).safeParse(data);
      return statusParsed.success && statusParsed.data.status === 'cancelled';
    },

    async appendEvent(runId, userId, eventType, payload) {
      const supabase = getSupabaseAdmin();

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const latest = await supabase
          .from('agent_run_events')
          .select('seq')
          .eq('run_id', runId)
          .eq('user_id', userId)
          .order('seq', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latest.error !== null) {
          throw new AppException(500, 'Failed to determine next event sequence.');
        }

        const currentSeq =
          latest.data !== null &&
          typeof latest.data === 'object' &&
          'seq' in latest.data &&
          typeof latest.data.seq === 'number'
            ? latest.data.seq
            : 0;
        const nextSeq = currentSeq + 1;

        const { data, error } = await supabase
          .from('agent_run_events')
          .insert({
            run_id: runId,
            user_id: userId,
            seq: nextSeq,
            event_type: eventType,
            payload,
          })
          .select(EVENT_COLUMNS)
          .single();

        if (error !== null) {
          if (isUniqueViolation(error)) {
            continue;
          }
          throw new AppException(500, 'Failed to append agent run event.');
        }

        const parsed = eventRowSchema.safeParse(data);
        if (!parsed.success) {
          throw new AppException(500, 'Database row for agent_run_events failed validation.');
        }
        return parsed.data;
      }

      throw new AppException(500, 'Failed to allocate unique event sequence.');
    },

    async recordToolCall(entry) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('tool_calls')
        .upsert(entry, { onConflict: 'run_id,tool_call_id' })
        .select(TOOL_CALL_COLUMNS)
        .single();

      if (error !== null) {
        throw new AppException(500, 'Failed to record tool call.');
      }

      const parsed = toolCallRowSchema.safeParse(data);
      if (!parsed.success) {
        throw new AppException(500, 'Database row for tool_calls failed validation.');
      }
      return parsed.data;
    },

    async listConversationMessages(conversationId, userId, limit) {
      const supabase = getSupabaseAdmin();
      const safeLimit = Math.min(Math.max(1, limit), 50);
      const { data, error } = await supabase
        .from('chat_messages')
        .select(MESSAGE_COLUMNS)
        .eq('conversation_id', conversationId)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(safeLimit);

      if (error !== null) {
        throw new AppException(500, 'Failed to load conversation messages.');
      }

      const parsed = z.array(messageRowSchema).safeParse(data ?? []);
      if (!parsed.success) {
        throw new AppException(500, 'Database rows for chat_messages failed validation.');
      }

      return [...parsed.data].reverse();
    },

    async saveAssistantMessage(input) {
      return saveAssistantMessageWithClient(
        getSupabaseAdmin() as unknown as AssistantMessageClient,
        input,
      );
    },

    async completeRun(runId, userId, update) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .update({
          status: 'completed',
          assistant_message_id: update.assistant_message_id,
          steps_used: update.steps_used,
          input_tokens: update.input_tokens,
          output_tokens: update.output_tokens,
          completed_at: new Date().toISOString(),
        })
        .eq('id', runId)
        .eq('user_id', userId)
        .eq('status', 'running')
        .select('id');

      if (error !== null) {
        throw new AppException(500, 'Failed to complete agent run.');
      }

      return Array.isArray(data) && data.length > 0;
    },

    async failRun(runId, userId, sanitizedError, stepsUsed) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .update({
          status: 'failed',
          error_message: sanitizedError,
          steps_used: stepsUsed,
          completed_at: new Date().toISOString(),
        })
        .eq('id', runId)
        .eq('user_id', userId)
        .in('status', ['queued', 'running'])
        .select('id');

      if (error !== null) {
        throw new AppException(500, 'Failed to mark agent run as failed.');
      }

      return Array.isArray(data) && data.length > 0;
    },

    async markCancelled(runId, userId, stepsUsed) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .update({
          status: 'cancelled',
          steps_used: stepsUsed,
          cancelled_at: new Date().toISOString(),
        })
        .eq('id', runId)
        .eq('user_id', userId)
        .in('status', ['queued', 'running'])
        .select('id');

      if (error !== null) {
        throw new AppException(500, 'Failed to mark agent run as cancelled.');
      }

      return Array.isArray(data) && data.length > 0;
    },
  };
}
