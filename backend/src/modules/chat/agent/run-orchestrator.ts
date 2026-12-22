import { generateText, isStepCount, type LanguageModel, type ToolSet } from 'ai';
import { z } from 'zod';
import { env } from '../../../config/env.js';
import type { JobHandler } from '../../../jobs/worker-runner.js';
import { sanitizeJobError } from '../../../jobs/postgres-job-queue.js';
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

const DEFAULT_MAX_STEPS = 6;
const MIN_MAX_STEPS = 1;
const MAX_MAX_STEPS = 12;
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_CANCEL_POLL_INTERVAL_MS = 1_000;
const DEFAULT_MAX_HISTORY_MESSAGES = 20;
const MAX_LOGGED_VALUE_CHARS = 500;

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

function summarizeRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    return { value: sanitizeJobError(String(value), MAX_LOGGED_VALUE_CHARS) };
  }

  const serialized = JSON.stringify(value);
  if (serialized.length <= MAX_LOGGED_VALUE_CHARS) {
    return value as Record<string, unknown>;
  }

  return {
    truncated: true,
    preview: sanitizeJobError(serialized, MAX_LOGGED_VALUE_CHARS),
  };
}

function wrapToolForObservability(
  toolName: string,
  originalTool: ToolSet[string],
  context: {
    readonly runId: string;
    readonly userId: string;
    readonly agentRepo: AgentRunRepository;
    readonly getCurrentStep: () => number;
  },
): ToolSet[string] {
  const executeFn = 'execute' in originalTool ? originalTool.execute : undefined;
  if (typeof executeFn !== 'function') {
    return originalTool;
  }

  return {
    ...originalTool,
    execute: async (input: unknown, options: unknown) => {
      const startedAt = Date.now();
      const toolCallId =
        typeof options === 'object' &&
        options !== null &&
        'toolCallId' in options &&
        typeof options.toolCallId === 'string' &&
        options.toolCallId.trim() !== ''
          ? options.toolCallId
          : `${toolName}-${startedAt}`;
      const stepNumber = context.getCurrentStep();
      const sanitizedArgs = summarizeRecord(input);

      await context.agentRepo.appendEvent(
        context.runId,
        context.userId,
        'tool_call_started',
        {
          tool_call_id: toolCallId,
          tool_name: toolName,
          step_number: stepNumber,
        },
      );

      try {
        const result: unknown = await (
          executeFn as (arg: unknown, opts: unknown) => Promise<unknown>
        )(input, options);
        const latencyMs = Math.max(0, Date.now() - startedAt);
        const resultSummary = summarizeRecord(result);

        await context.agentRepo.recordToolCall({
          run_id: context.runId,
          user_id: context.userId,
          tool_call_id: toolCallId,
          tool_name: toolName,
          step_number: stepNumber,
          status: 'completed',
          args: sanitizedArgs,
          result_summary: resultSummary,
          error_message: null,
          latency_ms: latencyMs,
        });

        await context.agentRepo.appendEvent(
          context.runId,
          context.userId,
          'tool_call_completed',
          {
            tool_call_id: toolCallId,
            tool_name: toolName,
            step_number: stepNumber,
            latency_ms: latencyMs,
          },
        );

        return result;
      } catch (error: unknown) {
        const latencyMs = Math.max(0, Date.now() - startedAt);
        const errorMessage = sanitizeJobError(error);

        await context.agentRepo.recordToolCall({
          run_id: context.runId,
          user_id: context.userId,
          tool_call_id: toolCallId,
          tool_name: toolName,
          step_number: stepNumber,
          status: 'failed',
          args: sanitizedArgs,
          result_summary: null,
          error_message: errorMessage,
          latency_ms: latencyMs,
        });

        await context.agentRepo.appendEvent(
          context.runId,
          context.userId,
          'tool_call_failed',
          {
            tool_call_id: toolCallId,
            tool_name: toolName,
            step_number: stepNumber,
            latency_ms: latencyMs,
            error: errorMessage,
          },
        );

        throw error;
      }
    },
  } as ToolSet[string];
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

  const combinedController = new AbortController();
  let cancelledByDb = false;
  let timedOut = false;
  let stepsUsed = 0;

  const onExternalAbort = (): void => {
    combinedController.abort(input.signal?.reason);
  };
  if (input.signal !== undefined) {
    if (input.signal.aborted) {
      combinedController.abort(input.signal.reason);
    } else {
      input.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    combinedController.abort(new Error('Agent run timed out.'));
  }, timeoutMs);

  let cancelPollBusy = false;
  const cancelPollTimer = setInterval(() => {
    if (cancelPollBusy || combinedController.signal.aborted) {
      return;
    }
    cancelPollBusy = true;
    void deps.agentRepo
      .isRunCancelled(input.runId, input.userId)
      .then((cancelled) => {
        if (cancelled && !combinedController.signal.aborted) {
          cancelledByDb = true;
          combinedController.abort(new Error('Agent run cancelled by user.'));
        }
      })
      .catch(() => {
        void 0;
      })
      .finally(() => {
        cancelPollBusy = false;
      });
  }, cancelPollMs);

  try {
    const preRunCancelled = await deps.agentRepo.isRunCancelled(input.runId, input.userId);
    if (preRunCancelled) {
      cancelledByDb = true;
      combinedController.abort(new Error('Agent run cancelled by user.'));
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
      abortSignal: combinedController.signal,
      onStepEnd: async (event) => {
        stepsUsed += 1;
        await deps.agentRepo.appendEvent(input.runId, input.userId, 'step_completed', {
          step_number: stepsUsed,
          finish_reason: event.finishReason,
          tool_call_count: event.toolCalls.length,
        });
      },
    });

    const postRunCancelled =
      cancelledByDb || (await deps.agentRepo.isRunCancelled(input.runId, input.userId));
    if (postRunCancelled) {
      const marked = await deps.agentRepo.markCancelled(input.runId, input.userId, stepsUsed);
      if (marked) {
        await deps.agentRepo.appendEvent(input.runId, input.userId, 'run_cancelled', {
          steps_used: stepsUsed,
        });
      }
      return { status: 'cancelled', stepsUsed };
    }

    if (input.signal?.aborted === true && !cancelledByDb && !timedOut) {
      try {
        await deps.agentRepo.resetRunToQueued(input.runId, input.userId);
      } catch {
        void 0;
      }
      return { status: 'skipped', reason: 'aborted_externally' };
    }

    const finalText =
      result.text.trim() !== ''
        ? result.text.trim()
        : 'Pemrosesan selesai. Silakan periksa halaman Persetujuan bila ada draf aksi baru.';
    const inputTokens = result.totalUsage.inputTokens ?? 0;
    const outputTokens = result.totalUsage.outputTokens ?? 0;

    if (cancelledByDb || (await deps.agentRepo.isRunCancelled(input.runId, input.userId))) {
      const marked = await deps.agentRepo.markCancelled(input.runId, input.userId, stepsUsed);
      if (marked) {
        await deps.agentRepo.appendEvent(input.runId, input.userId, 'run_cancelled', {
          steps_used: stepsUsed,
        });
      }
      return { status: 'cancelled', stepsUsed };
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
    if (cancelledByDb || (await deps.agentRepo.isRunCancelled(input.runId, input.userId))) {
      const marked = await deps.agentRepo.markCancelled(input.runId, input.userId, stepsUsed);
      if (marked) {
        await deps.agentRepo.appendEvent(input.runId, input.userId, 'run_cancelled', {
          steps_used: stepsUsed,
        });
      }
      return { status: 'cancelled', stepsUsed };
    }

    if (input.signal?.aborted === true && !cancelledByDb && !timedOut) {
      try {
        await deps.agentRepo.resetRunToQueued(input.runId, input.userId);
      } catch {
        void 0;
      }
      return { status: 'skipped', reason: 'aborted_externally' };
    }

    const errorMessage = timedOut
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
    clearTimeout(timeoutTimer);
    clearInterval(cancelPollTimer);
    if (input.signal !== undefined) {
      input.signal.removeEventListener('abort', onExternalAbort);
    }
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
