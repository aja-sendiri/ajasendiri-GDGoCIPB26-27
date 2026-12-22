import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppException } from '../../exceptions/app-exception.js';
import type { JobQueue } from '../../jobs/job-queue.dto.js';
import { getJobQueue, getJobSqlClient } from '../../jobs/job-queue.js';
import { createBunSqlExecutor } from '../../jobs/postgres-job-queue.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  AgentRunEventRecord,
  AgentRunRecord,
  AgentRunStatus,
  ChatMessageRecord,
  ToolCallRecord,
} from './agent/agent.dto.js';
import type {
  ChatRepository,
  ConversationDetailRecord,
  ConversationRecord,
  EnqueueMessageDto,
  EnqueueMessageResult,
  RunDetailRecord,
} from './chat.dto.js';

const CONVERSATION_COLUMNS = 'id, user_id, title, status, metadata, created_at, updated_at';
const MESSAGE_COLUMNS =
  'id, conversation_id, user_id, role, content, parts, metadata, idempotency_key, created_at';
const AGENT_RUN_COLUMNS =
  'id, conversation_id, user_id, trigger_message_id, assistant_message_id, status, provider, model, steps_used, input_tokens, output_tokens, error_message, idempotency_key, metadata, started_at, completed_at, cancelled_at, created_at, updated_at';
const TOOL_CALL_COLUMNS =
  'id, run_id, user_id, tool_call_id, tool_name, step_number, status, args, result_summary, error_message, latency_ms, created_at';
const EVENT_COLUMNS = 'id, run_id, user_id, seq, event_type, payload, created_at';

const TERMINAL_RUN_STATUSES = new Set<AgentRunStatus>(['completed', 'failed', 'cancelled']);

const timestampSchema = z.union([z.string(), z.date()]).transform((value) =>
  value instanceof Date ? value.toISOString() : value,
);

const nullableTimestampSchema = z
  .union([z.string(), z.date()])
  .nullable()
  .transform((value) => (value instanceof Date ? value.toISOString() : value));

const conversationRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  title: z.string().nullable(),
  status: z.enum(['active', 'archived']),
  metadata: z.record(z.string(), z.unknown()).default({}),
  created_at: timestampSchema,
  updated_at: timestampSchema,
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
  created_at: timestampSchema,
});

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
  started_at: nullableTimestampSchema,
  completed_at: nullableTimestampSchema,
  cancelled_at: nullableTimestampSchema,
  created_at: timestampSchema,
  updated_at: timestampSchema,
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
  created_at: timestampSchema,
});

const eventRowSchema = z.object({
  id: z.string(),
  run_id: z.string(),
  user_id: z.string(),
  seq: z.number().int().positive(),
  event_type: z.string(),
  payload: z.record(z.string(), z.unknown()).default({}),
  created_at: timestampSchema,
});

const existingRunRowSchema = z.object({
  id: z.string(),
  conversation_id: z.string(),
  trigger_message_id: z.string().nullable(),
  status: agentRunStatusSchema,
});

const insertedIdRowSchema = z.object({
  id: z.string(),
});

export async function cancelRunInTransaction(
  txExecutor: { query(text: string, values?: readonly unknown[]): Promise<readonly unknown[]> },
  runId: string,
  userId: string,
): Promise<AgentRunRecord | null> {
  const cancelledAt = new Date().toISOString();

  const updatedRows = await txExecutor.query(
    `update public.agent_runs
     set status = 'cancelled',
         cancelled_at = $3::timestamptz
     where id = $1
       and user_id = $2
       and status in ('queued', 'running')
     returning ${AGENT_RUN_COLUMNS}`,
    [runId, userId, cancelledAt],
  );

  if (updatedRows[0] === undefined) {
    return null;
  }

  const parsed = agentRunRowSchema.safeParse(updatedRows[0]);
  if (!parsed.success) {
    throw new AppException(500, 'Database row for agent_runs failed validation.');
  }

  const payloadJson = JSON.stringify({
    steps_used: parsed.data.steps_used,
  });

  for (let attempt = 0; attempt < 5; attempt += 1) {
    await txExecutor.query('savepoint sp_cancel_event');
    try {
      await txExecutor.query(
        `insert into public.agent_run_events (run_id, user_id, seq, event_type, payload)
         values (
           $1,
           $2,
           coalesce((select max(seq) from public.agent_run_events where run_id = $1 and user_id = $2), 0) + 1,
           'run_cancelled',
           $3::jsonb
         )`,
        [runId, userId, payloadJson],
      );
      await txExecutor.query('release savepoint sp_cancel_event');
      break;
    } catch (error: unknown) {
      try {
        await txExecutor.query('rollback to savepoint sp_cancel_event');
      } catch {
        void 0;
      }
      const isConflict =
        typeof error === 'object' &&
        error !== null &&
        (('code' in error && error.code === '23505') ||
          ('errno' in error && error.errno === '23505'));
      try {
        await txExecutor.query('release savepoint sp_cancel_event');
      } catch {
        void 0;
      }
      if (!isConflict || attempt === 4) {
        throw error;
      }
    }
  }

  return parsed.data;
}

const countRowSchema = z.object({
  total: z.union([z.number(), z.string()]).transform(Number),
});

export async function enqueueMessageRunInTransaction(
  txExecutor: { query(text: string, values?: readonly unknown[]): Promise<readonly unknown[]> },
  userId: string,
  input: EnqueueMessageDto,
  jobQueue: JobQueue,
  rateLimits: { readonly dailyLimit: number; readonly burstLimitPerMin: number },
): Promise<EnqueueMessageResult> {
  const messageKey = `msg:${input.idempotency_key}`;
  const runKey = `run:${input.idempotency_key}`;

  await txExecutor.query(
    'select pg_advisory_xact_lock(hashtextextended($1, 0))',
    [userId],
  );

  const convRows = await txExecutor.query(
    'select id from public.conversations where id = $1 and user_id = $2 limit 1',
    [input.conversation_id, userId],
  );
  if (convRows.length === 0) {
    throw new AppException(404, 'Percakapan tidak ditemukan.');
  }

  const existingRuns = await txExecutor.query(
    'select id, conversation_id, trigger_message_id, status from public.agent_runs where user_id = $1 and idempotency_key = $2 limit 1',
    [userId, runKey],
  );
  if (existingRuns[0] !== undefined) {
    const parsed = existingRunRowSchema.safeParse(existingRuns[0]);
    if (!parsed.success) {
      throw new AppException(500, 'Existing agent run row failed validation.');
    }
    return {
      conversation_id: parsed.data.conversation_id,
      message_id: parsed.data.trigger_message_id ?? '',
      run_id: parsed.data.id,
      status: parsed.data.status,
      idempotent_replay: true,
    };
  }

  const nowMs = Date.now();
  const burstSinceIso = new Date(nowMs - 60_000).toISOString();
  const dailySinceIso = new Date(nowMs - 86_400_000).toISOString();

  const burstRows = await txExecutor.query(
    'select count(*)::integer as total from public.agent_runs where user_id = $1 and created_at >= $2::timestamptz',
    [userId, burstSinceIso],
  );
  const burstParsed = countRowSchema.safeParse(burstRows[0] ?? { total: 0 });
  const burstCount = burstParsed.success ? burstParsed.data.total : 0;
  if (burstCount >= rateLimits.burstLimitPerMin) {
    throw new AppException(
      429,
      'Terlalu banyak permintaan dalam satu menit. Silakan tunggu sebentar dan coba lagi.',
    );
  }

  const dailyRows = await txExecutor.query(
    'select count(*)::integer as total from public.agent_runs where user_id = $1 and created_at >= $2::timestamptz',
    [userId, dailySinceIso],
  );
  const dailyParsed = countRowSchema.safeParse(dailyRows[0] ?? { total: 0 });
  const dailyCount = dailyParsed.success ? dailyParsed.data.total : 0;
  if (dailyCount >= rateLimits.dailyLimit) {
    throw new AppException(
      429,
      'Kuota harian permintaan AI Anda telah tercapai. Silakan coba lagi besok.',
    );
  }

  const partsJson = JSON.stringify([{ type: 'text', text: input.content }]);
  const insertedMessages = await txExecutor.query(
    `insert into public.chat_messages (conversation_id, user_id, role, content, parts, idempotency_key)
     values ($1, $2, 'user', $3, $4::jsonb, $5)
     on conflict (user_id, idempotency_key) where idempotency_key is not null do nothing
     returning id`,
    [input.conversation_id, userId, input.content, partsJson, messageKey],
  );

  let messageId: string;
  if (insertedMessages[0] !== undefined) {
    const parsedMsg = insertedIdRowSchema.safeParse(insertedMessages[0]);
    if (!parsedMsg.success) {
      throw new AppException(500, 'Inserted message row failed validation.');
    }
    messageId = parsedMsg.data.id;
  } else {
    const existingMessages = await txExecutor.query(
      'select id from public.chat_messages where user_id = $1 and idempotency_key = $2 limit 1',
      [userId, messageKey],
    );
    const parsedMsg = insertedIdRowSchema.safeParse(existingMessages[0]);
    if (!parsedMsg.success) {
      throw new AppException(500, 'Failed to resolve idempotent message.');
    }
    messageId = parsedMsg.data.id;
  }

  const insertedRuns = await txExecutor.query(
    `insert into public.agent_runs (conversation_id, user_id, trigger_message_id, status, idempotency_key)
     values ($1, $2, $3, 'queued', $4)
     on conflict (user_id, idempotency_key) do nothing
     returning id, conversation_id, trigger_message_id, status`,
    [input.conversation_id, userId, messageId, runKey],
  );

  if (insertedRuns[0] === undefined) {
    const racedRuns = await txExecutor.query(
      'select id, conversation_id, trigger_message_id, status from public.agent_runs where user_id = $1 and idempotency_key = $2 limit 1',
      [userId, runKey],
    );
    const parsedRace = existingRunRowSchema.safeParse(racedRuns[0]);
    if (!parsedRace.success) {
      throw new AppException(500, 'Failed to resolve idempotent agent run.');
    }
    return {
      conversation_id: parsedRace.data.conversation_id,
      message_id: parsedRace.data.trigger_message_id ?? messageId,
      run_id: parsedRace.data.id,
      status: parsedRace.data.status,
      idempotent_replay: true,
    };
  }

  const parsedRun = existingRunRowSchema.safeParse(insertedRuns[0]);
  if (!parsedRun.success) {
    throw new AppException(500, 'Inserted agent run row failed validation.');
  }

  await jobQueue.enqueueAgentRun(
    {
      run_id: parsedRun.data.id,
      conversation_id: input.conversation_id,
      user_id: userId,
      trigger_message_id: messageId,
    },
    { tx: txExecutor },
  );

  await txExecutor.query(
    'update public.conversations set updated_at = now() where id = $1 and user_id = $2',
    [input.conversation_id, userId],
  );

  return {
    conversation_id: input.conversation_id,
    message_id: messageId,
    run_id: parsedRun.data.id,
    status: parsedRun.data.status,
    idempotent_replay: false,
  };
}

export const defaultChatRepository: ChatRepository = {
  async createConversation(userId, title) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .insert({
        user_id: userId,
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

  async listConversations(userId, limit) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .select(CONVERSATION_COLUMNS)
      .eq('user_id', userId)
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

  async findConversationById(id, userId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .select(CONVERSATION_COLUMNS)
      .eq('id', id)
      .eq('user_id', userId)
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

  async listMessages(conversationId, userId, limit) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('chat_messages')
      .select(MESSAGE_COLUMNS)
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error !== null) {
      throw new AppException(500, 'Failed to load conversation messages.');
    }

    const parsed = z.array(messageRowSchema).safeParse(data ?? []);
    if (!parsed.success) {
      throw new AppException(500, 'Database rows for chat_messages failed validation.');
    }
    return [...parsed.data].reverse();
  },

  async findLatestRunForConversation(conversationId, userId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('agent_runs')
      .select(AGENT_RUN_COLUMNS)
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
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

  async findExistingRunByIdempotencyKey(userId, idempotencyKey) {
    const supabase = getSupabaseAdmin();
    const runKey = `run:${idempotencyKey}`;
    const { data, error } = await supabase
      .from('agent_runs')
      .select(AGENT_RUN_COLUMNS)
      .eq('user_id', userId)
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
        input,
        jobQueue,
        resolvedLimits,
      ),
    );
  },

  async findRunById(runId, userId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('agent_runs')
      .select(AGENT_RUN_COLUMNS)
      .eq('id', runId)
      .eq('user_id', userId)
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

  async listToolCallsForRun(runId, userId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('tool_calls')
      .select(TOOL_CALL_COLUMNS)
      .eq('run_id', runId)
      .eq('user_id', userId)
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

  async cancelRun(runId, userId) {
    const sql = getJobSqlClient();
    return sql.begin(async (tx) =>
      cancelRunInTransaction(createBunSqlExecutor(tx), runId, userId),
    );
  },

  async listRunEventsAfter(runId, userId, afterSeq, limit) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('agent_run_events')
      .select(EVENT_COLUMNS)
      .eq('run_id', runId)
      .eq('user_id', userId)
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

export async function createConversation(
  userId: string,
  title: string | null,
  repo: ChatRepository = defaultChatRepository,
): Promise<ConversationRecord> {
  return repo.createConversation(userId, title);
}

export async function listConversations(
  userId: string,
  limit: number,
  repo: ChatRepository = defaultChatRepository,
): Promise<ConversationRecord[]> {
  return repo.listConversations(userId, limit);
}

export async function getConversationDetail(
  conversationId: string,
  userId: string,
  messageLimit: number,
  repo: ChatRepository = defaultChatRepository,
): Promise<ConversationDetailRecord> {
  const conversation = await repo.findConversationById(conversationId, userId);
  if (conversation === null) {
    throw new AppException(404, 'Percakapan tidak ditemukan.');
  }

  const [messages, latestRun] = await Promise.all([
    repo.listMessages(conversationId, userId, messageLimit),
    repo.findLatestRunForConversation(conversationId, userId),
  ]);

  return {
    conversation,
    messages,
    latestRun,
  };
}

export interface ChatRateLimitOptions {
  readonly dailyLimit?: number | undefined;
  readonly burstLimitPerMin?: number | undefined;
}

export async function enqueueMessageRun(
  userId: string,
  input: EnqueueMessageDto,
  repo: ChatRepository = defaultChatRepository,
  jobQueue?: JobQueue,
  rateLimits?: ChatRateLimitOptions,
): Promise<EnqueueMessageResult> {
  const resolvedLimits = {
    dailyLimit: rateLimits?.dailyLimit ?? env.chatDailyRunLimit,
    burstLimitPerMin: rateLimits?.burstLimitPerMin ?? env.chatBurstRunLimitPerMin,
  };

  if (repo !== defaultChatRepository) {
    const conversation = await repo.findConversationById(input.conversation_id, userId);
    if (conversation === null) {
      throw new AppException(404, 'Percakapan tidak ditemukan.');
    }

    const existing = await repo.findExistingRunByIdempotencyKey(
      userId,
      input.idempotency_key,
    );
    if (existing !== null) {
      return {
        conversation_id: existing.conversation_id,
        message_id: existing.trigger_message_id ?? '',
        run_id: existing.id,
        status: existing.status,
        idempotent_replay: true,
      };
    }

    const nowMs = Date.now();
    const [burstCount, dailyCount] = await Promise.all([
      repo.countRunsSince(userId, new Date(nowMs - 60_000).toISOString()),
      repo.countRunsSince(userId, new Date(nowMs - 86_400_000).toISOString()),
    ]);

    if (burstCount >= resolvedLimits.burstLimitPerMin) {
      throw new AppException(
        429,
        'Terlalu banyak permintaan dalam satu menit. Silakan tunggu sebentar dan coba lagi.',
      );
    }

    if (dailyCount >= resolvedLimits.dailyLimit) {
      throw new AppException(
        429,
        'Kuota harian permintaan AI Anda telah tercapai. Silakan coba lagi besok.',
      );
    }
  }

  const queue = jobQueue ?? getJobQueue();
  return repo.enqueueMessageRunAtomic(userId, input, queue, resolvedLimits);
}

export async function getRunDetail(
  runId: string,
  userId: string,
  repo: ChatRepository = defaultChatRepository,
): Promise<RunDetailRecord> {
  const run = await repo.findRunById(runId, userId);
  if (run === null) {
    throw new AppException(404, 'Eksekusi agen tidak ditemukan.');
  }

  const toolCalls = await repo.listToolCallsForRun(runId, userId);
  return { run, toolCalls };
}

export async function cancelAgentRun(
  runId: string,
  userId: string,
  repo: ChatRepository = defaultChatRepository,
): Promise<AgentRunRecord> {
  const cancelled = await repo.cancelRun(runId, userId);
  if (cancelled !== null) {
    return cancelled;
  }

  const existing = await repo.findRunById(runId, userId);
  if (existing === null) {
    throw new AppException(404, 'Eksekusi agen tidak ditemukan.');
  }

  if (TERMINAL_RUN_STATUSES.has(existing.status)) {
    throw new AppException(
      409,
      `Eksekusi agen tidak dapat dibatalkan dari status "${existing.status}".`,
    );
  }

  throw new AppException(409, 'Eksekusi agen tidak dapat dibatalkan saat ini.');
}

export async function requireRunForEvents(
  runId: string,
  userId: string,
  repo: ChatRepository = defaultChatRepository,
): Promise<AgentRunRecord> {
  const run = await repo.findRunById(runId, userId);
  if (run === null) {
    throw new AppException(404, 'Eksekusi agen tidak ditemukan.');
  }
  return run;
}
