import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppException } from '../../exceptions/app-exception.js';
import type { JobQueue } from '../../jobs/job-queue.dto.js';
import { getJobSqlClient } from '../../jobs/job-queue.js';
import { createBunSqlExecutor } from '../../jobs/postgres-job-queue.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  ChatRepository,
  EnqueueMessageDto,
  EnqueueMessageResult,
} from './chat.dto.js';
import { attachContextFilesToMessages } from './chat-attachments.helper.js';
import {
  AGENT_RUN_COLUMNS,
  CONVERSATION_COLUMNS,
  EVENT_COLUMNS,
  MESSAGE_COLUMNS,
  TOOL_CALL_COLUMNS,
  agentRunRowSchema,
  conversationRowSchema,
  eventRowSchema,
  messageRowSchema,
  toolCallRowSchema,
} from './chat.schemas.js';
import {
  cancelRunInTransaction,
  enqueueMessageRunInTransaction,
} from './chat.transactions.js';

export const defaultChatRepository: ChatRepository = {
  async createConversation(userId, workspaceId, title) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .insert({
        user_id: userId,
        workspace_id: workspaceId,
        title,
        status: 'active',
      })
      .select(CONVERSATION_COLUMNS)
      .single();

    if (error !== null) {
      throw new AppException(500, 'Failed to create conversation.');
    }

    const parsed = conversationRowSchema.safeParse(data);
    if (!parsed.success) {
      throw new AppException(500, 'Database row for conversations failed validation.');
    }
    return parsed.data;
  },

  async listConversations(userId, workspaceId, limit) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .select(CONVERSATION_COLUMNS)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .order('updated_at', { ascending: false })
      .limit(limit);

    if (error !== null) {
      throw new AppException(500, 'Failed to list conversations.');
    }

    const parsed = z.array(conversationRowSchema).safeParse(data ?? []);
    if (!parsed.success) {
      throw new AppException(500, 'Database rows for conversations failed validation.');
    }
    return parsed.data;
  },

  async findConversationById(id, userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .select(CONVERSATION_COLUMNS)
      .eq('id', id)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, 'Failed to load conversation.');
    }
    if (data === null) {
      return null;
    }

    const parsed = conversationRowSchema.safeParse(data);
    if (!parsed.success) {
      throw new AppException(500, 'Database row for conversations failed validation.');
    }
    return parsed.data;
  },

  async renameConversation(id, userId, workspaceId, title) {
    const sql = getJobSqlClient();
    const executor = createBunSqlExecutor(sql);
    const rows = await executor.query(
      `update public.conversations
       set title = $1,
           metadata = coalesce(metadata, '{}'::jsonb) || '{"title_source":"manual"}'::jsonb,
           updated_at = now()
       where id = $2
         and user_id = $3
         and workspace_id = $4
       returning ${CONVERSATION_COLUMNS}`,
      [title, id, userId, workspaceId],
    );
    if (rows[0] === undefined) {
      return null;
    }
    const parsed = conversationRowSchema.safeParse(rows[0]);
    if (!parsed.success) {
      throw new AppException(500, 'Database row for conversations failed validation.');
    }
    return parsed.data;
  },

  async listMessages(conversationId, userId, workspaceId, limit) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('chat_messages')
      .select(MESSAGE_COLUMNS)
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error !== null) {
      throw new AppException(500, 'Failed to load conversation messages.');
    }

    const parsed = z.array(messageRowSchema).safeParse(data ?? []);
    if (!parsed.success) {
      throw new AppException(500, 'Database rows for chat_messages failed validation.');
    }
    return attachContextFilesToMessages(supabase, userId, workspaceId, [...parsed.data].reverse());
  },

  async findLatestRunForConversation(conversationId, userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('agent_runs')
      .select(AGENT_RUN_COLUMNS)
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, 'Failed to load latest agent run.');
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

  async findExistingRunByIdempotencyKey(userId, workspaceId, idempotencyKey) {
    const supabase = getSupabaseAdmin();
    const runKey = `run:${idempotencyKey}`;
    const { data, error } = await supabase
      .from('agent_runs')
      .select(AGENT_RUN_COLUMNS)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .eq('idempotency_key', runKey)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, 'Failed to check existing agent run.');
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

  async countRunsSince(userId, sinceIso) {
    const supabase = getSupabaseAdmin();
    const { count, error } = await supabase
      .from('agent_runs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', sinceIso);

    if (error !== null) {
      throw new AppException(500, 'Failed to count recent agent runs.');
    }

    return count ?? 0;
  },

  async enqueueMessageRunAtomic(
    userId: string,
    workspaceId: string,
    input: EnqueueMessageDto,
    jobQueue: JobQueue,
    rateLimits?: { readonly dailyLimit: number; readonly burstLimitPerMin: number },
  ): Promise<EnqueueMessageResult> {
    const sql = getJobSqlClient();
    const resolvedLimits = {
      dailyLimit: rateLimits?.dailyLimit ?? env.chatDailyRunLimit,
      burstLimitPerMin: rateLimits?.burstLimitPerMin ?? env.chatBurstRunLimitPerMin,
    };

    return sql.begin(async (tx) =>
      enqueueMessageRunInTransaction(
        createBunSqlExecutor(tx),
        userId,
        workspaceId,
        input,
        jobQueue,
        resolvedLimits,
      ),
    );
  },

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
      throw new AppException(500, 'Failed to load agent run.');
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

  async listToolCallsForRun(runId, userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('tool_calls')
      .select(TOOL_CALL_COLUMNS)
      .eq('run_id', runId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: true });

    if (error !== null) {
      throw new AppException(500, 'Failed to load tool calls.');
    }

    const parsed = z.array(toolCallRowSchema).safeParse(data ?? []);
    if (!parsed.success) {
      throw new AppException(500, 'Database rows for tool_calls failed validation.');
    }
    return parsed.data;
  },

  async cancelRun(runId, userId, workspaceId) {
    const sql = getJobSqlClient();
    return sql.begin(async (tx) =>
      cancelRunInTransaction(createBunSqlExecutor(tx), runId, userId, workspaceId),
    );
  },

  async listRunEventsAfter(runId, userId, workspaceId, afterSeq, limit) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('agent_run_events')
      .select(EVENT_COLUMNS)
      .eq('run_id', runId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .gt('seq', afterSeq)
      .order('seq', { ascending: true })
      .limit(limit);

    if (error !== null) {
      throw new AppException(500, 'Failed to load agent run events.');
    }

    const parsed = z.array(eventRowSchema).safeParse(data ?? []);
    if (!parsed.success) {
      throw new AppException(500, 'Database rows for agent_run_events failed validation.');
    }
    return parsed.data;
  },
};
