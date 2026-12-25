import { AppException } from '../../exceptions/app-exception.js';
import type { JobQueue } from '../../jobs/job-queue.dto.js';
import { isUniqueViolation } from '../../lib/db-helpers.js';
import { MAX_SKILL_IDS_PER_MESSAGE } from '../skills/skills.dto.js';
import type { AgentRunRecord } from './agent/agent.dto.js';
import type { EnqueueMessageDto, EnqueueMessageResult } from './chat.dto.js';
import {
  AGENT_RUN_COLUMNS,
  agentRunRowSchema,
  conversationModeRowSchema,
  countRowSchema,
  existingRunRowSchema,
  insertedIdRowSchema,
} from './chat.schemas.js';

export interface SqlTxExecutor {
  query(text: string, values?: readonly unknown[]): Promise<readonly unknown[]>;
}

export async function cancelRunInTransaction(
  txExecutor: SqlTxExecutor,
  runId: string,
  userId: string,
  workspaceId: string,
): Promise<AgentRunRecord | null> {
  const cancelledAt = new Date().toISOString();

  const updatedRows = await txExecutor.query(
    `update public.agent_runs
     set status = 'cancelled',
         cancelled_at = $4::timestamptz
     where id = $1
       and user_id = $2
       and workspace_id = $3
       and status in ('queued', 'running', 'waiting_input')
     returning ${AGENT_RUN_COLUMNS}`,
    [runId, userId, workspaceId, cancelledAt],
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
        `insert into public.agent_run_events (run_id, user_id, workspace_id, seq, event_type, payload)
         values (
           $1,
           $2,
           $3,
           coalesce((select max(seq) from public.agent_run_events where run_id = $1 and user_id = $2 and workspace_id = $3), 0) + 1,
           'run_cancelled',
           $4::jsonb
         )`,
        [runId, userId, workspaceId, payloadJson],
      );
      await txExecutor.query('release savepoint sp_cancel_event');
      break;
    } catch (error: unknown) {
      try {
        await txExecutor.query('rollback to savepoint sp_cancel_event');
      } catch {
        void 0;
      }
      const isConflict = isUniqueViolation(error);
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

export async function resolveWaitingInputRunsInTransaction(
  txExecutor: SqlTxExecutor,
  conversationId: string,
  userId: string,
  workspaceId: string,
): Promise<void> {
  const completedAt = new Date().toISOString();
  await txExecutor.query(
    `update public.agent_runs
     set status = 'completed',
         completed_at = coalesce(completed_at, $4::timestamptz)
     where conversation_id = $1
       and user_id = $2
       and workspace_id = $3
       and status = 'waiting_input'`,
    [conversationId, userId, workspaceId, completedAt],
  );
}

export async function enqueueMessageRunInTransaction(
  txExecutor: SqlTxExecutor,
  userId: string,
  workspaceId: string,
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
    'select id, mode from public.conversations where id = $1 and user_id = $2 and workspace_id = $3 limit 1',
    [input.conversation_id, userId, workspaceId],
  );
  if (convRows.length === 0) {
    throw new AppException(404, 'Percakapan tidak ditemukan.');
  }
  const convParsed = conversationModeRowSchema.safeParse(convRows[0]);
  const resolvedMode = input.mode ?? (convParsed.success ? convParsed.data.mode : 'manual');

  const uniqueFileIds = Array.from(new Set(input.context_file_ids ?? []));
  if (uniqueFileIds.length > 0) {
    const fileRows = await txExecutor.query(
      'select id from public.context_files where user_id = $1 and workspace_id = $2 and id = any($3::uuid[])',
      [userId, workspaceId, uniqueFileIds],
    );
    if (fileRows.length !== uniqueFileIds.length) {
      throw new AppException(404, 'Berkas konteks tidak ditemukan pada workspace aktif.');
    }
  }

  const uniqueSkillIds = Array.from(new Set(input.skill_ids ?? []));
  if (uniqueSkillIds.length > MAX_SKILL_IDS_PER_MESSAGE) {
    throw new AppException(400, `Maksimal ${MAX_SKILL_IDS_PER_MESSAGE} skill per pesan.`);
  }
  if (uniqueSkillIds.length > 0) {
    const skillRows = await txExecutor.query(
      `select id from public.skills
       where id = any($1::uuid[])
         and is_enabled = true
         and (
           (is_builtin = true and workspace_id is null)
           or (is_builtin = false and user_id = $2 and workspace_id = $3)
         )`,
      [uniqueSkillIds, userId, workspaceId],
    );
    if (skillRows.length !== uniqueSkillIds.length) {
      throw new AppException(404, 'Skill tidak ditemukan atau tidak aktif pada workspace ini.');
    }
  }

  const existingRuns = await txExecutor.query(
    'select id, conversation_id, trigger_message_id, status from public.agent_runs where user_id = $1 and workspace_id = $2 and idempotency_key = $3 limit 1',
    [userId, workspaceId, runKey],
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
    `insert into public.chat_messages (conversation_id, user_id, workspace_id, role, content, parts, idempotency_key)
     values ($1, $2, $3, 'user', $4, $5::jsonb, $6)
     on conflict (workspace_id, idempotency_key) where idempotency_key is not null do nothing
     returning id`,
    [input.conversation_id, userId, workspaceId, input.content, partsJson, messageKey],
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
      'select id from public.chat_messages where user_id = $1 and workspace_id = $2 and idempotency_key = $3 limit 1',
      [userId, workspaceId, messageKey],
    );
    const parsedMsg = insertedIdRowSchema.safeParse(existingMessages[0]);
    if (!parsedMsg.success) {
      throw new AppException(500, 'Failed to resolve idempotent message.');
    }
    messageId = parsedMsg.data.id;
  }

  const insertedRuns = await txExecutor.query(
    `insert into public.agent_runs (conversation_id, user_id, workspace_id, trigger_message_id, status, mode, idempotency_key)
     values ($1, $2, $3, $4, 'queued', $5, $6)
     on conflict (workspace_id, idempotency_key) do nothing
     returning id, conversation_id, trigger_message_id, status`,
    [input.conversation_id, userId, workspaceId, messageId, resolvedMode, runKey],
  );

  if (insertedRuns[0] === undefined) {
    const racedRuns = await txExecutor.query(
      'select id, conversation_id, trigger_message_id, status from public.agent_runs where user_id = $1 and workspace_id = $2 and idempotency_key = $3 limit 1',
      [userId, workspaceId, runKey],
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

  for (const contextFileId of uniqueFileIds) {
    await txExecutor.query(
      `insert into public.chat_message_files (user_id, workspace_id, message_id, context_file_id)
       values ($1, $2, $3, $4)
       on conflict (message_id, context_file_id) do nothing`,
      [userId, workspaceId, messageId, contextFileId],
    );
  }

  for (const skillId of uniqueSkillIds) {
    await txExecutor.query(
      `insert into public.chat_message_skills (message_id, skill_id)
       values ($1, $2)
       on conflict (message_id, skill_id) do nothing`,
      [messageId, skillId],
    );
  }

  await resolveWaitingInputRunsInTransaction(
    txExecutor,
    input.conversation_id,
    userId,
    workspaceId,
  );

  await jobQueue.enqueueAgentRun(
    {
      run_id: parsedRun.data.id,
      conversation_id: input.conversation_id,
      user_id: userId,
      workspace_id: workspaceId,
      trigger_message_id: messageId,
    },
    { tx: txExecutor },
  );

  await txExecutor.query(
    'update public.conversations set updated_at = now(), mode = $4 where id = $1 and user_id = $2 and workspace_id = $3',
    [input.conversation_id, userId, workspaceId, resolvedMode],
  );

  return {
    conversation_id: input.conversation_id,
    message_id: messageId,
    run_id: parsedRun.data.id,
    status: parsedRun.data.status,
    mode: resolvedMode,
    idempotent_replay: false,
  };
}
