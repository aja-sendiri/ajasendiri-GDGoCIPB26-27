import { env } from '../../config/env.js';
import { AppException } from '../../exceptions/app-exception.js';
import type { JobQueue } from '../../jobs/job-queue.dto.js';
import { getJobQueue } from '../../jobs/job-queue.js';
import type { ApprovalActionType } from '../approvals/approvals.dto.js';
import type { AgentRunEventRecord, AgentRunRecord, AgentRunStatus } from './agent/agent.dto.js';
import { sanitizeReasoningText } from './agent/run-orchestrator.helpers.js';
import type {
  ActionPolicyRepository,
  WorkspaceActionPolicyRecord,
} from './chat-policies.dto.js';
import { defaultActionPolicyRepository } from './chat-policies.repository.js';
import type {
  ChatRepository,
  ConversationDetailRecord,
  ConversationRecord,
  EnqueueMessageDto,
  EnqueueMessageResult,
  RunDetailRecord,
  RunReasoningStep,
} from './chat.dto.js';
import { defaultChatRepository } from './chat.repository.js';

export { defaultChatRepository } from './chat.repository.js';
export {
  cancelRunInTransaction,
  enqueueMessageRunInTransaction,
} from './chat.transactions.js';

const TERMINAL_RUN_STATUSES = new Set<AgentRunStatus>(['completed', 'failed', 'cancelled']);

export async function createConversation(
  userId: string,
  workspaceId: string,
  title: string | null,
  repo: ChatRepository = defaultChatRepository,
): Promise<ConversationRecord> {
  return repo.createConversation(userId, workspaceId, title);
}

export async function renameConversation(
  conversationId: string,
  userId: string,
  workspaceId: string,
  title: string,
  repo: ChatRepository = defaultChatRepository,
): Promise<ConversationRecord> {
  if (repo.renameConversation === undefined) {
    throw new AppException(500, 'Rename conversation is not configured.');
  }
  const updated = await repo.renameConversation(conversationId, userId, workspaceId, title);
  if (updated === null) {
    throw new AppException(404, 'Percakapan tidak ditemukan.');
  }
  return updated;
}

export async function listConversations(
  userId: string,
  workspaceId: string,
  limit: number,
  repo: ChatRepository = defaultChatRepository,
): Promise<ConversationRecord[]> {
  return repo.listConversations(userId, workspaceId, limit);
}

export async function getConversationDetail(
  conversationId: string,
  userId: string,
  workspaceId: string,
  messageLimit: number,
  repo: ChatRepository = defaultChatRepository,
): Promise<ConversationDetailRecord> {
  const conversation = await repo.findConversationById(conversationId, userId, workspaceId);
  if (conversation === null) {
    throw new AppException(404, 'Percakapan tidak ditemukan.');
  }

  const [messages, latestRun] = await Promise.all([
    repo.listMessages(conversationId, userId, workspaceId, messageLimit),
    repo.findLatestRunForConversation(conversationId, userId, workspaceId),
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
  workspaceId: string,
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
    const conversation = await repo.findConversationById(
      input.conversation_id,
      userId,
      workspaceId,
    );
    if (conversation === null) {
      throw new AppException(404, 'Percakapan tidak ditemukan.');
    }

    const existing = await repo.findExistingRunByIdempotencyKey(
      userId,
      workspaceId,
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
  return repo.enqueueMessageRunAtomic(userId, workspaceId, input, queue, resolvedLimits);
}

export function extractReasoningStepsFromEvents(
  events: readonly AgentRunEventRecord[],
): RunReasoningStep[] {
  const byStep = new Map<number, string>();
  for (const event of events) {
    if (event.event_type !== 'step_completed') {
      continue;
    }
    const rawStep = event.payload.step_number;
    const rawReasoning = event.payload.reasoning;
    if (
      typeof rawStep !== 'number' ||
      !Number.isInteger(rawStep) ||
      rawStep < 1 ||
      typeof rawReasoning !== 'string'
    ) {
      continue;
    }
    const sanitized = sanitizeReasoningText(rawReasoning, 500);
    if (sanitized !== null) {
      byStep.set(rawStep, sanitized);
    }
  }
  return Array.from(byStep.entries())
    .sort(([a], [b]) => a - b)
    .map(([step_number, text]) => ({ step_number, text }));
}

export async function getRunDetail(
  runId: string,
  userId: string,
  workspaceId: string,
  repo: ChatRepository = defaultChatRepository,
): Promise<RunDetailRecord> {
  const run = await repo.findRunById(runId, userId, workspaceId);
  if (run === null) {
    throw new AppException(404, 'Eksekusi agen tidak ditemukan.');
  }

  const [toolCalls, events] = await Promise.all([
    repo.listToolCallsForRun(runId, userId, workspaceId),
    repo.listRunEventsAfter(runId, userId, workspaceId, 0, 200),
  ]);
  const reasoningSteps = extractReasoningStepsFromEvents(events);
  return { run, toolCalls, reasoningSteps };
}

export async function cancelAgentRun(
  runId: string,
  userId: string,
  workspaceId: string,
  repo: ChatRepository = defaultChatRepository,
): Promise<AgentRunRecord> {
  const cancelled = await repo.cancelRun(runId, userId, workspaceId);
  if (cancelled !== null) {
    return cancelled;
  }

  const existing = await repo.findRunById(runId, userId, workspaceId);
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
  workspaceId: string,
  repo: ChatRepository = defaultChatRepository,
): Promise<AgentRunRecord> {
  const run = await repo.findRunById(runId, userId, workspaceId);
  if (run === null) {
    throw new AppException(404, 'Eksekusi agen tidak ditemukan.');
  }
  return run;
}

export async function listWorkspaceActionPolicies(
  userId: string,
  workspaceId: string,
  policyRepo: ActionPolicyRepository = defaultActionPolicyRepository,
): Promise<WorkspaceActionPolicyRecord[]> {
  return policyRepo.listWorkspacePolicies(userId, workspaceId);
}

export async function deleteWorkspaceActionPolicy(
  userId: string,
  workspaceId: string,
  actionType: ApprovalActionType,
  policyRepo: ActionPolicyRepository = defaultActionPolicyRepository,
): Promise<void> {
  const deleted = await policyRepo.deleteWorkspacePolicy(userId, workspaceId, actionType);
  if (!deleted) {
    throw new AppException(404, 'Kebijakan izin aksi tidak ditemukan.');
  }
}
