import { generateText, isStepCount, type LanguageModel } from 'ai';
import { env } from '../../../config/env.js';
import type { JobHandler } from '../../../jobs/worker-runner.js';
import type { JobQueue } from '../../../jobs/job-queue.dto.js';
import { getLanguageModel, toSanitizedAiException } from '../../../lib/ai.js';
import { supabaseApprovalsRepository } from '../../approvals/approvals.service.js';
import type { ActionPolicyRepository, AgentMode } from '../chat-policies.dto.js';
import { defaultActionPolicyRepository } from '../chat-policies.repository.js';
import type { SkillsRepository } from '../../skills/skills.dto.js';
import { defaultSkillsRepository } from '../../skills/skills.repository.js';
import type { AskUserPayload } from '../tools/ask-user.tool.js';
import type { FileContextRepository } from '../tools/file-context.dto.js';
import { createSupabaseFileContextRepository } from '../tools/file-context.repository.js';
import {
  createSupabaseReadToolsRepositories,
  type ReadToolsRepositories,
} from '../tools/read-tools.js';
import type { AgentRunRepository } from './agent.dto.js';
import { createSupabaseAgentRunRepository } from './agent.repository.js';
import { buildAgentMessages, buildAgentSystemInstructions } from './prompts.js';
import { createRunAbortGuard } from './run-abort-guard.js';
import { generateAndPersistConversationTitle } from '../chat-title.service.js';
import { finalizeAgentRun } from './run-orchestrator-finish.helper.js';
import {
  agentRunJobPayloadSchema,
  buildOrchestratorTools,
  buildStepCompletedPayload,
  clampMaxSteps,
  loadActiveSkillsForMessage,
  persistPartialCancelledAssistantMessage,
  recordRunFailure,
  resolveDefaultGmailTools,
  type GmailToolsInput,
} from './run-orchestrator.helpers.js';

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_CANCEL_POLL_INTERVAL_MS = 1_000;
const DEFAULT_MAX_HISTORY_MESSAGES = 20;

export interface AgentOrchestratorDependencies {
  readonly agentRepo: AgentRunRepository;
  readonly readRepos: ReadToolsRepositories;
  readonly fileRepo?: FileContextRepository | undefined;
  readonly gmailTools?: GmailToolsInput | undefined;
  readonly policyRepo?: Pick<ActionPolicyRepository, 'isActionAllowed'> | undefined;
  readonly skillsRepo?: Pick<SkillsRepository, 'listEnabledSkillsByMessageId'> | undefined;
  readonly jobQueue?: JobQueue | undefined;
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
  readonly workspaceId: string;
  readonly triggerMessageId: string;
  readonly attempt?: number | undefined;
  readonly signal?: AbortSignal | undefined;
}

export type AgentOrchestrationOutcome =
  | { readonly status: 'completed'; readonly stepsUsed: number; readonly assistantMessageId: string }
  | { readonly status: 'waiting_input'; readonly stepsUsed: number; readonly assistantMessageId: string }
  | { readonly status: 'failed'; readonly stepsUsed: number; readonly errorMessage: string }
  | { readonly status: 'cancelled'; readonly stepsUsed: number }
  | { readonly status: 'skipped'; readonly reason: string };

export async function runAgentOrchestration(
  input: AgentOrchestrationInput,
  deps: AgentOrchestratorDependencies,
): Promise<AgentOrchestrationOutcome> {
  const existingRun = await deps.agentRepo.findRunById(input.runId, input.userId, input.workspaceId);
  if (existingRun === null) return { status: 'skipped', reason: 'run_not_found' };
  if (existingRun.workspace_id !== input.workspaceId) return { status: 'skipped', reason: 'workspace_mismatch' };
  if (existingRun.status === 'cancelled') return { status: 'cancelled', stepsUsed: existingRun.steps_used };
  if (
    existingRun.status === 'completed' ||
    existingRun.status === 'failed' ||
    existingRun.status === 'waiting_input'
  ) {
    return { status: 'skipped', reason: `already_${existingRun.status}` };
  }

  const providerName = deps.providerName ?? env.aiProvider;
  const modelName = deps.modelName ?? env.aiModel;
  const runMode: AgentMode = existingRun.mode ?? 'manual';
  const maxSteps = clampMaxSteps(deps.maxSteps ?? env.aiMaxSteps);
  const timeoutMs = Math.max(100, Math.trunc(deps.timeoutMs ?? DEFAULT_TIMEOUT_MS));
  const cancelPollMs = Math.max(50, Math.trunc(deps.cancelPollIntervalMs ?? DEFAULT_CANCEL_POLL_INTERVAL_MS));
  const maxHistory = Math.max(1, Math.trunc(deps.maxHistoryMessages ?? DEFAULT_MAX_HISTORY_MESSAGES));

  const allowReclaimRunning = (input.attempt ?? 1) > 1;
  const claimed = await deps.agentRepo.claimRun(
    input.runId,
    input.userId,
    input.workspaceId,
    providerName,
    modelName,
    allowReclaimRunning,
  );
  if (claimed === null || claimed.workspace_id !== input.workspaceId) {
    const latest = await deps.agentRepo.findRunById(input.runId, input.userId, input.workspaceId);
    if (latest?.status === 'cancelled') return { status: 'cancelled', stepsUsed: latest.steps_used };
    return { status: 'skipped', reason: 'run_not_claimable' };
  }

  await deps.agentRepo.appendEvent(
    input.runId,
    input.userId,
    input.workspaceId,
    'run_started',
    { provider: providerName, model: modelName, max_steps: maxSteps },
  );

  let stepsUsed = 0;
  let partialAssistantText = '';
  let partialSaved = false;
  const savePartial = async () => {
    if (partialSaved) return;
    partialSaved = true;
    await persistPartialCancelledAssistantMessage({
      agentRepo: deps.agentRepo, runId: input.runId, conversationId: input.conversationId,
      userId: input.userId, workspaceId: input.workspaceId, partialText: partialAssistantText,
      stepsUsed, providerName, modelName, mode: runMode,
    });
  };
  const abortGuard = createRunAbortGuard({
    runId: input.runId,
    userId: input.userId,
    workspaceId: input.workspaceId,
    agentRepo: deps.agentRepo,
    timeoutMs,
    cancelPollMs,
    externalSignal: input.signal,
    onBeforeCancel: savePartial,
  });

  try {
    if (await deps.agentRepo.isRunCancelled(input.runId, input.userId, input.workspaceId)) {
      abortGuard.markCancelledByDb();
    }

    const history = await deps.agentRepo.listConversationMessages(
      input.conversationId,
      input.userId,
      input.workspaceId,
      maxHistory,
    );
    const messages = buildAgentMessages(history, maxHistory);
    if (messages.length === 0) {
      const errorMessage = 'Tidak ada pesan pengguna untuk diproses.';
      await recordRunFailure(deps.agentRepo, input.runId, input.userId, input.workspaceId, errorMessage, 0);
      return { status: 'failed', stepsUsed: 0, errorMessage };
    }

    let askUserPayload: AskUserPayload | null = null;
    const tools = buildOrchestratorTools({
      userId: input.userId,
      workspaceId: input.workspaceId,
      conversationId: input.conversationId,
      triggerMessageId: input.triggerMessageId,
      runId: input.runId,
      mode: runMode,
      agentRepo: deps.agentRepo,
      readRepos: deps.readRepos,
      fileRepo: deps.fileRepo,
      gmailMessagesRepo: deps.gmailTools?.messagesRepo,
      gmailRepo: deps.gmailTools?.gmailRepo,
      gmailSyncQueue: deps.gmailTools?.syncQueue,
      policyRepo: deps.policyRepo,
      jobQueue: deps.jobQueue,
      onAskUserRequested: (payload) => { askUserPayload = payload; },
      getCurrentStep: () => stepsUsed + 1,
    });

    const activeSkills = await loadActiveSkillsForMessage(
      deps.skillsRepo,
      input.triggerMessageId,
      input.userId,
      input.workspaceId,
    );
    const result = await generateText({
      model: deps.getModel(),
      instructions: buildAgentSystemInstructions(runMode, activeSkills),
      messages,
      tools,
      stopWhen: [isStepCount(maxSteps), () => askUserPayload !== null],
      abortSignal: abortGuard.signal,
      onStepEnd: async (event) => {
        stepsUsed += 1;
        if (event.text.trim() !== '') partialAssistantText = event.text.trim();
        await deps.agentRepo.appendEvent(
          input.runId, input.userId, input.workspaceId, 'step_completed',
          buildStepCompletedPayload(stepsUsed, event.finishReason, event.toolCalls.length, event.reasoningText),
        );
      },
    });
    if (result.text.trim() !== '') partialAssistantText = result.text.trim();
    const postCancel = await abortGuard.cancelIfRequested(stepsUsed);
    if (postCancel !== null) return postCancel;

    const postExternalAbort = await abortGuard.skipIfExternalAbort();
    if (postExternalAbort !== null) {
      return postExternalAbort;
    }

    const capturedAskUser = askUserPayload as AskUserPayload | null;
    const finalText =
      result.text.trim() !== ''
        ? result.text.trim()
        : capturedAskUser !== null
          ? capturedAskUser.question
          : 'Pemrosesan selesai. Silakan periksa halaman Persetujuan bila ada draf aksi baru.';
    const inputTokens = result.totalUsage.inputTokens ?? 0;
    const outputTokens = result.totalUsage.outputTokens ?? 0;

    const preSaveCancel = await abortGuard.cancelIfRequested(stepsUsed);
    if (preSaveCancel !== null) {
      return preSaveCancel;
    }

    const messageMetadata: Record<string, unknown> = {
      run_id: input.runId,
      steps_used: stepsUsed,
      provider: providerName,
      model: modelName,
      mode: runMode,
      ...(capturedAskUser !== null ? { ask_user: capturedAskUser } : {}),
    };

    const assistantMessage = await deps.agentRepo.saveAssistantMessage({
      conversation_id: input.conversationId,
      user_id: input.userId,
      workspace_id: input.workspaceId,
      content: finalText,
      parts: [{ type: 'text', text: finalText }],
      metadata: messageMetadata,
      idempotency_key: `assistant:${input.runId}`,
    });

    await generateAndPersistConversationTitle({
      agentRepo: deps.agentRepo,
      runId: input.runId,
      conversationId: input.conversationId,
      userId: input.userId,
      workspaceId: input.workspaceId,
      history,
      assistantMessage: finalText,
      getModel: deps.getModel,
      parentSignal: abortGuard.signal,
    });

    return finalizeAgentRun({
      agentRepo: deps.agentRepo,
      runId: input.runId,
      userId: input.userId,
      workspaceId: input.workspaceId,
      assistantMessageId: assistantMessage.id,
      stepsUsed,
      inputTokens,
      outputTokens,
      capturedAskUser,
    });
  } catch (error: unknown) {
    const catchCancel = await abortGuard.cancelIfRequested(stepsUsed);
    if (catchCancel !== null) return catchCancel;
    const catchExternalAbort = await abortGuard.skipIfExternalAbort();
    if (catchExternalAbort !== null) {
      return catchExternalAbort;
    }

    const errorMessage = abortGuard.isTimedOut()
      ? 'Waktu eksekusi agen melebihi batas yang ditentukan.'
      : toSanitizedAiException(error, providerName).message;

    await recordRunFailure(deps.agentRepo, input.runId, input.userId, input.workspaceId, errorMessage, stepsUsed);
    return { status: 'failed', stepsUsed, errorMessage };
  } finally {
    abortGuard.cleanup();
  }
}

export function createAgentRunJobHandler(
  deps?: Partial<AgentOrchestratorDependencies>,
): JobHandler {
  const providedJobQueue = deps?.jobQueue;
  const resolvedDeps: AgentOrchestratorDependencies = {
    agentRepo: deps?.agentRepo ?? createSupabaseAgentRunRepository(),
    readRepos: deps?.readRepos ?? {
      ...createSupabaseReadToolsRepositories(),
      approvals: supabaseApprovalsRepository,
    },
    fileRepo: deps?.fileRepo ?? createSupabaseFileContextRepository(),
    gmailTools: resolveDefaultGmailTools(
      deps?.gmailTools,
      providedJobQueue !== undefined ? () => providedJobQueue : undefined,
    ),
    policyRepo: deps?.policyRepo ?? defaultActionPolicyRepository,
    skillsRepo: deps?.skillsRepo ?? defaultSkillsRepository,
    jobQueue: providedJobQueue,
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
        workspaceId: parsed.data.workspace_id,
        triggerMessageId: parsed.data.trigger_message_id,
        attempt: job.attempts,
        signal,
      },
      resolvedDeps,
    );
  };
}
