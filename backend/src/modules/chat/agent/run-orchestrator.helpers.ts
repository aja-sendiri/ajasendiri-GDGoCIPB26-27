import type { ToolSet } from 'ai';
import { z } from 'zod';
import { createActionDraftTool } from '../tools/draft-tool.js';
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

export interface BuildOrchestratorToolsInput {
  readonly userId: string;
  readonly workspaceId: string;
  readonly conversationId: string;
  readonly triggerMessageId: string;
  readonly runId: string;
  readonly agentRepo: AgentRunRepository;
  readonly readRepos: ReadToolsRepositories;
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
    approvalsRepo: input.readRepos.approvals,
    contactsRepo: input.readRepos.contacts,
  });

  const observableContext = {
    runId: input.runId,
    userId: input.userId,
    workspaceId: input.workspaceId,
    agentRepo: input.agentRepo,
    getCurrentStep: input.getCurrentStep,
  };

  return {
    read_products: wrapToolForObservability('read_products', readTools.read_products, observableContext),
    read_contacts: wrapToolForObservability('read_contacts', readTools.read_contacts, observableContext),
    read_approvals_history: wrapToolForObservability(
      'read_approvals_history',
      readTools.read_approvals_history,
      observableContext,
    ),
    create_action_draft: wrapToolForObservability('create_action_draft', draftTool, observableContext),
  };
}
