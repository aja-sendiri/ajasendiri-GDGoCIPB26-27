import { z } from 'zod';
import { AppException } from '../../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../../lib/supabase.js';

export type AgentRunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface AgentRunRecord {
  readonly id: string;
  readonly conversation_id: string;
  readonly user_id: string;
  readonly trigger_message_id: string | null;
  readonly assistant_message_id: string | null;
  readonly status: AgentRunStatus;
  readonly provider: string | null;
  readonly model: string | null;
  readonly steps_used: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly error_message: string | null;
  readonly idempotency_key: string;
  readonly metadata: Record<string, unknown>;
  readonly started_at: string | null;
  readonly completed_at: string | null;
  readonly cancelled_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface AgentRunEventRecord {
  readonly id: string;
  readonly run_id: string;
  readonly user_id: string;
  readonly seq: number;
  readonly event_type: string;
  readonly payload: Record<string, unknown>;
  readonly created_at: string;
}

export interface ToolCallRecord {
  readonly id: string;
  readonly run_id: string;
  readonly user_id: string;
  readonly tool_call_id: string;
  readonly tool_name: string;
  readonly step_number: number;
  readonly status: 'pending' | 'completed' | 'failed';
  readonly args: Record<string, unknown>;
  readonly result_summary: Record<string, unknown> | null;
  readonly error_message: string | null;
  readonly latency_ms: number | null;
  readonly created_at: string;
}

export interface ChatMessageRecord {
  readonly id: string;
  readonly conversation_id: string;
  readonly user_id: string;
  readonly role: 'user' | 'assistant' | 'system' | 'tool';
  readonly content: string;
  readonly parts: readonly Record<string, unknown>[];
  readonly metadata: Record<string, unknown>;
  readonly idempotency_key: string | null;
  readonly created_at: string;
}

export interface RecordToolCallInput {
  readonly run_id: string;
  readonly user_id: string;
  readonly tool_call_id: string;
  readonly tool_name: string;
  readonly step_number: number;
  readonly status: 'completed' | 'failed';
  readonly args: Record<string, unknown>;
  readonly result_summary: Record<string, unknown> | null;
  readonly error_message: string | null;
  readonly latency_ms: number;
}

export interface SaveAssistantMessageInput {
  readonly conversation_id: string;
  readonly user_id: string;
  readonly content: string;
  readonly parts: readonly Record<string, unknown>[];
  readonly metadata: Record<string, unknown>;
  readonly idempotency_key: string;
}

export interface CompleteRunInput {
  readonly assistant_message_id: string;
  readonly steps_used: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
}

export interface AgentRunRepository {
  findRunById(runId: string, userId: string): Promise<AgentRunRecord | null>;
  claimRun(
    runId: string,
    userId: string,
    provider: string,
    model: string,
    allowReclaimRunning?: boolean,
  ): Promise<AgentRunRecord | null>;
  resetRunToQueued(runId: string, userId: string): Promise<boolean>;
  isRunCancelled(runId: string, userId: string): Promise<boolean>;
  appendEvent(
    runId: string,
    userId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<AgentRunEventRecord>;
  recordToolCall(entry: RecordToolCallInput): Promise<ToolCallRecord>;
  listConversationMessages(
    conversationId: string,
    userId: string,
    limit: number,
  ): Promise<ChatMessageRecord[]>;
  saveAssistantMessage(input: SaveAssistantMessageInput): Promise<ChatMessageRecord>;
  completeRun(runId: string, userId: string, update: CompleteRunInput): Promise<boolean>;
  failRun(
    runId: string,
    userId: string,
    sanitizedError: string,
    stepsUsed: number,
  ): Promise<boolean>;
  markCancelled(runId: string, userId: string, stepsUsed: number): Promise<boolean>;
}

const AGENT_RUN_COLUMNS =
  'id, conversation_id, user_id, trigger_message_id, assistant_message_id, status, provider, model, steps_used, input_tokens, output_tokens, error_message, idempotency_key, metadata, started_at, completed_at, cancelled_at, created_at, updated_at';

const EVENT_COLUMNS = 'id, run_id, user_id, seq, event_type, payload, created_at';
const TOOL_CALL_COLUMNS =
  'id, run_id, user_id, tool_call_id, tool_name, step_number, status, args, result_summary, error_message, latency_ms, created_at';
const MESSAGE_COLUMNS =
  'id, conversation_id, user_id, role, content, parts, metadata, idempotency_key, created_at';

const agentRunStatusSchema = z.enum([
  'queued',
  'running',
  'completed',
  'failed',
  'cancelled',
]);

const agentRunRowSchema = z.object({
  id: z.string(),
  conversation_id: z.string(),
  user_id: z.string(),
  trigger_message_id: z.string().nullable(),
  assistant_message_id: z.string().nullable(),
  status: agentRunStatusSchema,
  provider: z.string().nullable(),
  model: z.string().nullable(),
  steps_used: z.number().int().nonnegative(),
  input_tokens: z.number().int().nonnegative(),
  output_tokens: z.number().int().nonnegative(),
  error_message: z.string().nullable(),
  idempotency_key: z.string(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  started_at: z.string().nullable(),
  completed_at: z.string().nullable(),
  cancelled_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

const eventRowSchema = z.object({
  id: z.string(),
  run_id: z.string(),
  user_id: z.string(),
  seq: z.number().int().positive(),
  event_type: z.string(),
  payload: z.record(z.string(), z.unknown()).default({}),
  created_at: z.string(),
});

const toolCallRowSchema = z.object({
  id: z.string(),
  run_id: z.string(),
  user_id: z.string(),
  tool_call_id: z.string(),
  tool_name: z.string(),
  step_number: z.number().int().nonnegative(),
  status: z.enum(['pending', 'completed', 'failed']),
  args: z.record(z.string(), z.unknown()).default({}),
  result_summary: z.record(z.string(), z.unknown()).nullable(),
  error_message: z.string().nullable(),
  latency_ms: z.number().int().nonnegative().nullable(),
  created_at: z.string(),
});

const messageRowSchema = z.object({
  id: z.string(),
  conversation_id: z.string(),
  user_id: z.string(),
  role: z.enum(['user', 'assistant', 'system', 'tool']),
  content: z.string(),
  parts: z.array(z.record(z.string(), z.unknown())).default([]),
  metadata: z.record(z.string(), z.unknown()).default({}),
  idempotency_key: z.string().nullable(),
  created_at: z.string(),
});

function isUniqueViolation(error: { readonly code?: string }): boolean {
  return error.code === '23505';
}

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
