import type { ToolSet } from 'ai';
import { z } from 'zod';
import type { JobQueue } from '../../../jobs/job-queue.dto.js';
import { getJobQueue } from '../../../jobs/job-queue.js';
import { sanitizeJobError } from '../../../jobs/postgres-job-queue.js';
import type { ActionPolicyRepository, AgentMode } from '../chat-policies.dto.js';
import type { SkillPromptEntry, SkillsRepository } from '../../skills/skills.dto.js';
import { createAskUserTool, type AskUserPayload } from '../tools/ask-user.tool.js';
import { createActionDraftTool } from '../tools/draft-tool.js';
import type { FileContextRepository } from '../tools/file-context.dto.js';
import { createReadFileContextTool } from '../tools/file-context.tool.js';
import { createGmailTools } from '../tools/gmail-tools.js';
import type { GmailMessagesRepository, GmailRepository, GmailSyncQueue } from '../../gmail/gmail.dto.js';
import {
  supabaseGmailMessagesRepository,
  supabaseGmailRepository,
} from '../../gmail/gmail.repository.js';
import {
  createReadTools,
  type ReadToolsRepositories,
} from '../tools/read-tools.js';
import type { AgentRunRepository } from './agent.dto.js';
import { wrapToolForObservability } from './run-tool-observer.js';

export const DEFAULT_MAX_STEPS = 6;
const MIN_MAX_STEPS = 1;
const MAX_MAX_STEPS = 12;

export const agentRunJobPayloadSchema = z.object({
  run_id: z.uuid(),
  conversation_id: z.uuid(),
  user_id: z.uuid(),
  workspace_id: z.uuid(),
  trigger_message_id: z.uuid(),
});

export function clampMaxSteps(value: number | undefined): number {
  const candidate = value ?? DEFAULT_MAX_STEPS;
  if (!Number.isFinite(candidate)) {
    return DEFAULT_MAX_STEPS;
  }
  return Math.min(Math.max(MIN_MAX_STEPS, Math.trunc(candidate)), MAX_MAX_STEPS);
}

export interface GmailToolsInput {
  readonly messagesRepo?: GmailMessagesRepository | undefined;
  readonly gmailRepo?: GmailRepository | undefined;
  readonly syncQueue?: GmailSyncQueue | undefined;
}

export function createDefaultGmailSyncQueue(
  resolveQueue: () => Pick<JobQueue, 'enqueueSyncGmail'> = getJobQueue,
): GmailSyncQueue {
  return {
    async enqueueSyncGmail(payload) {
      const queue = resolveQueue();
      if (queue.enqueueSyncGmail === undefined) {
        throw new Error('sync_gmail queue adapter is not configured.');
      }
      return queue.enqueueSyncGmail(payload);
    },
  };
}

export function resolveDefaultGmailTools(
  override?: GmailToolsInput,
  resolveQueue: () => Pick<JobQueue, 'enqueueSyncGmail'> = getJobQueue,
): Required<GmailToolsInput> {
  return {
    messagesRepo: override?.messagesRepo ?? supabaseGmailMessagesRepository,
    gmailRepo: override?.gmailRepo ?? supabaseGmailRepository,
    syncQueue: override?.syncQueue ?? createDefaultGmailSyncQueue(resolveQueue),
  };
}

export interface BuildOrchestratorToolsInput {
  readonly userId: string;
  readonly workspaceId: string;
  readonly conversationId: string;
  readonly triggerMessageId: string;
  readonly runId: string;
  readonly mode?: AgentMode | undefined;
  readonly agentRepo: AgentRunRepository;
  readonly readRepos: ReadToolsRepositories;
  readonly fileRepo?: FileContextRepository | undefined;
  readonly gmailMessagesRepo?: GmailMessagesRepository | undefined;
  readonly gmailRepo?: GmailRepository | undefined;
  readonly gmailSyncQueue?: GmailSyncQueue | undefined;
  readonly policyRepo?: Pick<ActionPolicyRepository, 'isActionAllowed'> | undefined;
  readonly jobQueue?: JobQueue | undefined;
  readonly onAskUserRequested?: ((payload: AskUserPayload) => void) | undefined;
  readonly getCurrentStep: () => number;
}

export function buildOrchestratorTools(input: BuildOrchestratorToolsInput): ToolSet {
  const readTools = createReadTools(input.userId, input.workspaceId, input.readRepos);
  const draftTool = createActionDraftTool({
    userId: input.userId,
    workspaceId: input.workspaceId,
    sessionId: input.conversationId,
    messageId: input.triggerMessageId,
    runId: input.runId,
    mode: input.mode ?? 'manual',
    approvalsRepo: input.readRepos.approvals,
    contactsRepo: input.readRepos.contacts,
    productsRepo: input.readRepos.products,
    policyRepo: input.policyRepo,
    jobQueue: input.jobQueue,
  });
  const askUserTool = createAskUserTool({
    onAskUserRequested: input.onAskUserRequested,
  });

  const observableContext = {
    runId: input.runId,
    userId: input.userId,
    workspaceId: input.workspaceId,
    agentRepo: input.agentRepo,
    getCurrentStep: input.getCurrentStep,
  };

  const tools: ToolSet = {
    read_products: wrapToolForObservability('read_products', readTools.read_products, observableContext),
    read_contacts: wrapToolForObservability('read_contacts', readTools.read_contacts, observableContext),
    read_approvals_history: wrapToolForObservability(
      'read_approvals_history',
      readTools.read_approvals_history,
      observableContext,
    ),
    create_action_draft: wrapToolForObservability('create_action_draft', draftTool, observableContext),
    ask_user: wrapToolForObservability('ask_user', askUserTool, observableContext),
  };

  if (input.fileRepo !== undefined) {
    const fileTool = createReadFileContextTool({
      userId: input.userId,
      workspaceId: input.workspaceId,
      conversationId: input.conversationId,
      fileRepo: input.fileRepo,
    });
    tools.read_file_context = wrapToolForObservability(
      'read_file_context',
      fileTool,
      observableContext,
    );
  }

  if (input.gmailMessagesRepo !== undefined || input.gmailRepo !== undefined) {
    const gmailTools = createGmailTools({
      userId: input.userId,
      messagesRepo: input.gmailMessagesRepo ?? supabaseGmailMessagesRepository,
      gmailRepo: input.gmailRepo ?? supabaseGmailRepository,
      syncQueue: input.gmailSyncQueue,
    });
    tools.list_gmail_messages = wrapToolForObservability(
      'list_gmail_messages',
      gmailTools.list_gmail_messages,
      observableContext,
    );
    tools.read_gmail_message = wrapToolForObservability(
      'read_gmail_message',
      gmailTools.read_gmail_message,
      observableContext,
    );
  }

  return tools;
}

export async function loadActiveSkillsForMessage(
  skillsRepo: Pick<SkillsRepository, 'listEnabledSkillsByMessageId'> | undefined,
  messageId: string,
  userId: string,
  workspaceId: string,
): Promise<SkillPromptEntry[]> {
  if (skillsRepo?.listEnabledSkillsByMessageId === undefined) {
    return [];
  }
  return skillsRepo.listEnabledSkillsByMessageId(messageId, userId, workspaceId);
}

export async function recordRunFailure(
  agentRepo: AgentRunRepository,
  runId: string,
  userId: string,
  workspaceId: string,
  errorMessage: string,
  stepsUsed: number,
): Promise<void> {
  const failed = await agentRepo.failRun(
    runId,
    userId,
    workspaceId,
    errorMessage,
    stepsUsed,
  );
  if (failed) {
    await agentRepo.appendEvent(
      runId,
      userId,
      workspaceId,
      'run_failed',
      { error: errorMessage, steps_used: stepsUsed },
    );
  }
}

export function sanitizeReasoningText(raw: string, maxChars = 500): string | null {
  const collapsed = raw.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (collapsed === '') {
    return null;
  }
  const scrubbed = sanitizeJobError(collapsed, maxChars);
  return scrubbed === 'Job execution failed.' ? null : scrubbed;
}

export function buildStepCompletedPayload(
  stepNumber: number,
  finishReason: string,
  toolCallCount: number,
  reasoningText: string | undefined,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    step_number: stepNumber,
    finish_reason: finishReason,
    tool_call_count: toolCallCount,
  };
  if (typeof reasoningText === 'string') {
    const sanitized = sanitizeReasoningText(reasoningText, 500);
    if (sanitized !== null) {
      payload.reasoning = sanitized;
    }
  }
  return payload;
}

export async function persistPartialCancelledAssistantMessage(params: {
  readonly agentRepo: AgentRunRepository;
  readonly runId: string;
  readonly conversationId: string;
  readonly userId: string;
  readonly workspaceId: string;
  readonly partialText: string;
  readonly stepsUsed: number;
  readonly providerName: string;
  readonly modelName: string;
  readonly mode: AgentMode;
}): Promise<void> {
  const trimmed = params.partialText.trim();
  if (trimmed === '') {
    return;
  }
  try {
    await params.agentRepo.saveAssistantMessage({
      conversation_id: params.conversationId,
      user_id: params.userId,
      workspace_id: params.workspaceId,
      content: trimmed,
      parts: [{ type: 'text', text: trimmed }],
      metadata: {
        run_id: params.runId,
        steps_used: params.stepsUsed,
        provider: params.providerName,
        model: params.modelName,
        mode: params.mode,
        cancelled: true,
      },
      idempotency_key: `assistant:${params.runId}`,
    });
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.name : 'unknown';
    console.warn(
      JSON.stringify({
        scope: 'run_orchestrator',
        operation: 'persistPartialCancelledAssistantMessage',
        reason,
      }),
    );
  }
}
