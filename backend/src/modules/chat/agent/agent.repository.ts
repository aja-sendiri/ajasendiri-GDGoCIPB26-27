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
import {
  saveAssistantMessageWithClient,
  type AssistantMessageClient,
} from './agent-message.helper.js';
import {
  getConversationTitleStateFromSupabase,
  updateConversationTitleInSupabase,
} from './agent-title.helper.js';
import type { AgentRunRepository } from './agent.dto.js';

export { saveAssistantMessageWithClient, type AssistantMessageClient };

export function createSupabaseAgentRunRepository(): AgentRunRepository {
  return {
    async findRunById(runId, userId, workspaceId) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .select(AGENT_RUN_COLUMNS)
        .eq('id', runId)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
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

    async claimRun(runId, userId, workspaceId, provider, model, allowReclaimRunning = false) {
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
        .eq('workspace_id', workspaceId)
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

    async resetRunToQueued(runId, userId, workspaceId) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .update({ status: 'queued' })
        .eq('id', runId)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .eq('status', 'running')
        .select('id');

      if (error !== null) {
        throw new AppException(500, 'Failed to reset agent run to queued.');
      }
      return Array.isArray(data) && data.length > 0;
    },

    async isRunCancelled(runId, userId, workspaceId) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .select('status')
        .eq('id', runId)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .maybeSingle();

      if (error !== null || data === null) {
        return false;
      }

      const statusParsed = z.object({ status: agentRunStatusSchema }).safeParse(data);
      return statusParsed.success && statusParsed.data.status === 'cancelled';
    },

    async appendEvent(runId, userId, workspaceId, eventType, payload) {
      const supabase = getSupabaseAdmin();

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const latest = await supabase
          .from('agent_run_events')
          .select('seq')
          .eq('run_id', runId)
          .eq('user_id', userId)
          .eq('workspace_id', workspaceId)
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
            workspace_id: workspaceId,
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

    async listConversationMessages(conversationId, userId, workspaceId, limit) {
      const supabase = getSupabaseAdmin();
      const safeLimit = Math.min(Math.max(1, limit), 50);
      const { data, error } = await supabase
        .from('chat_messages')
        .select(MESSAGE_COLUMNS)
        .eq('conversation_id', conversationId)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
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

    async completeRun(runId, userId, workspaceId, update) {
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
        .eq('workspace_id', workspaceId)
        .eq('status', 'running')
        .select('id');

      if (error !== null) {
        throw new AppException(500, 'Failed to complete agent run.');
      }

      return Array.isArray(data) && data.length > 0;
    },

    async markWaitingInput(runId, userId, workspaceId, update) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('agent_runs')
        .update({
          status: 'waiting_input',
          assistant_message_id: update.assistant_message_id,
          steps_used: update.steps_used,
          input_tokens: update.input_tokens,
          output_tokens: update.output_tokens,
        })
        .eq('id', runId)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .eq('status', 'running')
        .select('id');

      if (error !== null) {
        throw new AppException(500, 'Failed to mark agent run as waiting input.');
      }

      return Array.isArray(data) && data.length > 0;
    },

    async failRun(runId, userId, workspaceId, sanitizedError, stepsUsed) {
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
        .eq('workspace_id', workspaceId)
        .in('status', ['queued', 'running'])
        .select('id');

      if (error !== null) {
        throw new AppException(500, 'Failed to mark agent run as failed.');
      }

      return Array.isArray(data) && data.length > 0;
    },

    async markCancelled(runId, userId, workspaceId, stepsUsed) {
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
        .eq('workspace_id', workspaceId)
        .in('status', ['queued', 'running', 'waiting_input'])
        .select('id');

      if (error !== null) {
        throw new AppException(500, 'Failed to mark agent run as cancelled.');
      }

      return Array.isArray(data) && data.length > 0;
    },

    getConversationTitleState: getConversationTitleStateFromSupabase,
    updateConversationTitle: updateConversationTitleInSupabase,
  };
}
