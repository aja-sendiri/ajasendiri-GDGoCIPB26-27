import { generateText, isStepCount, type LanguageModel, type ToolSet } from 'ai';
import { z } from 'zod';
import { env } from '../../../config/env.js';
import type { JobHandler } from '../../../jobs/worker-runner.js';
import { getLanguageModel, toSanitizedAiException } from '../../../lib/ai.js';
import { supabaseApprovalsRepository } from '../../approvals/approvals.service.js';
import { createActionDraftTool } from '../tools/draft-tool.js';
import {
  createReadTools,
  createSupabaseReadToolsRepositories,
  type ReadToolsRepositories,
} from '../tools/read-tools.js';
import type { AgentRunRepository } from './agent.dto.js';
import { createSupabaseAgentRunRepository } from './agent.repository.js';
import { AGENT_SYSTEM_INSTRUCTIONS, buildAgentMessages } from './prompts.js';
import { createRunAbortGuard } from './run-abort-guard.js';
import { wrapToolForObservability } from './run-tool-observer.js';

const DEFAULT_MAX_STEPS = 6;
const MIN_MAX_STEPS = 1;
const MAX_MAX_STEPS = 12;
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_CANCEL_POLL_INTERVAL_MS = 1_000;
const DEFAULT_MAX_HISTORY_MESSAGES = 20;

const agentRunJobPayloadSchema = z.object({
  run_id: z.uuid(),
  conversation_id: z.uuid(),
  user_id: z.uuid(),
  trigger_message_id: z.uuid(),
});

export interface AgentOrchestratorDependencies {
  readonly agentRepo: AgentRunRepository;
  readonly readRepos: ReadToolsRepositories;
  readonly getModel: () => LanguageModel;
  readonly providerName?: string | undefined;
  readonly modelName?: string | undefined;
  readonly maxSteps?: number | undefined;
  readonly timeoutMs?: number | undefined;
  readonly cancelPollIntervalMs?: number | undefined;
  readonly maxHistoryMessages?: number | undefined;
}

export interface AgentOrchestrationInput {
  readonly runId: string;
  readonly conversationId: string;
  readonly userId: string;
  readonly triggerMessageId: string;
  readonly attempt?: number | undefined;
  readonly signal?: AbortSignal | undefined;
}

export type AgentOrchestrationOutcome =
  | { readonly status: 'completed'; readonly stepsUsed: number; readonly assistantMessageId: string }
  | { readonly status: 'failed'; readonly stepsUsed: number; readonly errorMessage: string }
  | { readonly status: 'cancelled'; readonly stepsUsed: number }
  | { readonly status: 'skipped'; readonly reason: string };

function clampMaxSteps(value: number | undefined): number {
  const candidate = value ?? DEFAULT_MAX_STEPS;
  if (!Number.isFinite(candidate)) {
    return DEFAULT_MAX_STEPS;
  }
  return Math.min(Math.max(MIN_MAX_STEPS, Math.trunc(candidate)), MAX_MAX_STEPS);
}

export async function runAgentOrchestration(
  input: AgentOrchestrationInput,
  deps: AgentOrchestratorDependencies,
): Promise<AgentOrchestrationOutcome> {
  const existingRun = await deps.agentRepo.findRunById(input.runId, input.userId);
  if (existingRun === null) {
    return { status: 'skipped', reason: 'run_not_found' };
  }
  if (existingRun.status === 'cancelled') {
    return { status: 'cancelled', stepsUsed: existingRun.steps_used };
  }
  if (existingRun.status === 'completed' || existingRun.status === 'failed') {
    return { status: 'skipped', reason: `already_${existingRun.status}` };
  }

  const providerName = deps.providerName ?? env.aiProvider;
  const modelName = deps.modelName ?? env.aiModel;
  const maxSteps = clampMaxSteps(deps.maxSteps ?? env.aiMaxSteps);
  const timeoutMs = Math.max(100, Math.trunc(deps.timeoutMs ?? DEFAULT_TIMEOUT_MS));
  const cancelPollMs = Math.max(
    50,
    Math.trunc(deps.cancelPollIntervalMs ?? DEFAULT_CANCEL_POLL_INTERVAL_MS),
  );
  const maxHistory = Math.max(1, Math.trunc(deps.maxHistoryMessages ?? DEFAULT_MAX_HISTORY_MESSAGES));

  const allowReclaimRunning = (input.attempt ?? 1) > 1;
  const claimed = await deps.agentRepo.claimRun(
    input.runId,
    input.userId,
    providerName,
    modelName,
    allowReclaimRunning,
  );
  if (claimed === null) {
    const latest = await deps.agentRepo.findRunById(input.runId, input.userId);
    if (latest?.status === 'cancelled') {
      return { status: 'cancelled', stepsUsed: latest.steps_used };
    }
    return { status: 'skipped', reason: 'run_not_claimable' };
  }

  await deps.agentRepo.appendEvent(input.runId, input.userId, 'run_started', {
    provider: providerName,
    model: modelName,
    max_steps: maxSteps,
  });

  let stepsUsed = 0;
  const abortGuard = createRunAbortGuard({
    runId: input.runId,
    userId: input.userId,
    agentRepo: deps.agentRepo,
    timeoutMs,
    cancelPollMs,
    externalSignal: input.signal,
  });

  try {
    const preRunCancelled = await deps.agentRepo.isRunCancelled(input.runId, input.userId);
    if (preRunCancelled) {
      abortGuard.markCancelledByDb();
    }

    const history = await deps.agentRepo.listConversationMessages(
      input.conversationId,
      input.userId,
      maxHistory,
    );
    const messages = buildAgentMessages(history, maxHistory);
    if (messages.length === 0) {
      const errorMessage = 'Tidak ada pesan pengguna untuk diproses.';
      const failed = await deps.agentRepo.failRun(input.runId, input.userId, errorMessage, 0);
      if (failed) {
        await deps.agentRepo.appendEvent(input.runId, input.userId, 'run_failed', {
          error: errorMessage,
          steps_used: 0,
        });
      }
      return { status: 'failed', stepsUsed: 0, errorMessage };
    }

    const readTools = createReadTools(input.userId, deps.readRepos);
    const draftTool = createActionDraftTool({
      userId: input.userId,
      sessionId: input.conversationId,
      messageId: input.triggerMessageId,
      runId: input.runId,
      approvalsRepo: deps.readRepos.approvals,
      contactsRepo: deps.readRepos.contacts,
    });

    const observableContext = {
      runId: input.runId,
      userId: input.userId,
      agentRepo: deps.agentRepo,
      getCurrentStep: () => stepsUsed + 1,
    };

    const tools: ToolSet = {
      read_products: wrapToolForObservability(
        'read_products',
        readTools.read_products,
        observableContext,
      ),
      read_contacts: wrapToolForObservability(
        'read_contacts',
        readTools.read_contacts,
        observableContext,
      ),
      read_approvals_history: wrapToolForObservability(
        'read_approvals_history',
        readTools.read_approvals_history,
        observableContext,
      ),
      create_action_draft: wrapToolForObservability(
        'create_action_draft',
        draftTool,
        observableContext,
      ),
    };

    const model = deps.getModel();

    const result = await generateText({
      model,
      instructions: AGENT_SYSTEM_INSTRUCTIONS,
      messages,
      tools,
      stopWhen: isStepCount(maxSteps),
      abortSignal: abortGuard.signal,
      onStepEnd: async (event) => {
        stepsUsed += 1;
        await deps.agentRepo.appendEvent(input.runId, input.userId, 'step_completed', {
          step_number: stepsUsed,
          finish_reason: event.finishReason,
          tool_call_count: event.toolCalls.length,
        });
      },
    });

    const postCancel = await abortGuard.cancelIfRequested(stepsUsed);
    if (postCancel !== null) {
      return postCancel;
    }

    const postExternalAbort = await abortGuard.skipIfExternalAbort();
    if (postExternalAbort !== null) {
      return postExternalAbort;
    }

    const finalText =
      result.text.trim() !== ''
        ? result.text.trim()
        : 'Pemrosesan selesai. Silakan periksa halaman Persetujuan bila ada draf aksi baru.';
    const inputTokens = result.totalUsage.inputTokens ?? 0;
    const outputTokens = result.totalUsage.outputTokens ?? 0;

    const preSaveCancel = await abortGuard.cancelIfRequested(stepsUsed);
    if (preSaveCancel !== null) {
      return preSaveCancel;
    }

    const assistantMessage = await deps.agentRepo.saveAssistantMessage({
      conversation_id: input.conversationId,
      user_id: input.userId,
      content: finalText,
      parts: [{ type: 'text', text: finalText }],
      metadata: {
        run_id: input.runId,
        steps_used: stepsUsed,
        provider: providerName,
        model: modelName,
      },
      idempotency_key: `assistant:${input.runId}`,
    });

    const completed = await deps.agentRepo.completeRun(input.runId, input.userId, {
      assistant_message_id: assistantMessage.id,
      steps_used: stepsUsed,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
    });

    if (!completed) {
      if (await deps.agentRepo.isRunCancelled(input.runId, input.userId)) {
        return { status: 'cancelled', stepsUsed };
      }
      return { status: 'skipped', reason: 'run_state_changed' };
    }

    await deps.agentRepo.appendEvent(input.runId, input.userId, 'run_completed', {
      assistant_message_id: assistantMessage.id,
      steps_used: stepsUsed,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
    });

    return {
      status: 'completed',
      stepsUsed,
      assistantMessageId: assistantMessage.id,
    };
  } catch (error: unknown) {
    const catchCancel = await abortGuard.cancelIfRequested(stepsUsed);
    if (catchCancel !== null) {
      return catchCancel;
    }

    const catchExternalAbort = await abortGuard.skipIfExternalAbort();
    if (catchExternalAbort !== null) {
      return catchExternalAbort;
    }

    const errorMessage = abortGuard.isTimedOut()
      ? 'Waktu eksekusi agen melebihi batas yang ditentukan.'
      : toSanitizedAiException(error, providerName).message;

    const failed = await deps.agentRepo.failRun(input.runId, input.userId, errorMessage, stepsUsed);
    if (failed) {
      await deps.agentRepo.appendEvent(input.runId, input.userId, 'run_failed', {
        error: errorMessage,
        steps_used: stepsUsed,
      });
    }

    return { status: 'failed', stepsUsed, errorMessage };
  } finally {
    abortGuard.cleanup();
  }
}

export function createAgentRunJobHandler(
  deps?: Partial<AgentOrchestratorDependencies>,
): JobHandler {
  const resolvedDeps: AgentOrchestratorDependencies = {
    agentRepo: deps?.agentRepo ?? createSupabaseAgentRunRepository(),
    readRepos: deps?.readRepos ?? {
      ...createSupabaseReadToolsRepositories(),
      approvals: supabaseApprovalsRepository,
    },
    getModel: deps?.getModel ?? (() => getLanguageModel()),
    providerName: deps?.providerName,
    modelName: deps?.modelName,
    maxSteps: deps?.maxSteps,
    timeoutMs: deps?.timeoutMs,
    cancelPollIntervalMs: deps?.cancelPollIntervalMs,
    maxHistoryMessages: deps?.maxHistoryMessages,
  };

  return async ({ job, signal }) => {
    const parsed = agentRunJobPayloadSchema.safeParse(job.payload);
    if (!parsed.success) {
      throw new Error('Invalid agent_run job payload.');
    }

    await runAgentOrchestration(
      {
        runId: parsed.data.run_id,
        conversationId: parsed.data.conversation_id,
        userId: parsed.data.user_id,
        triggerMessageId: parsed.data.trigger_message_id,
        attempt: job.attempts,
        signal,
      },
      resolvedDeps,
    );
  };
}
