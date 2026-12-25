import type { AskUserPayload } from '../tools/ask-user.tool.js';
import type { AgentRunRepository } from './agent.dto.js';

export type FinalizeRunOutcome =
  | { readonly status: 'completed'; readonly stepsUsed: number; readonly assistantMessageId: string }
  | { readonly status: 'waiting_input'; readonly stepsUsed: number; readonly assistantMessageId: string }
  | { readonly status: 'cancelled'; readonly stepsUsed: number }
  | { readonly status: 'skipped'; readonly reason: string };

export async function finalizeAgentRun(params: {
  readonly agentRepo: AgentRunRepository;
  readonly runId: string;
  readonly userId: string;
  readonly workspaceId: string;
  readonly assistantMessageId: string;
  readonly stepsUsed: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly capturedAskUser: AskUserPayload | null;
}): Promise<FinalizeRunOutcome> {
  const update = {
    assistant_message_id: params.assistantMessageId,
    steps_used: params.stepsUsed,
    input_tokens: params.inputTokens,
    output_tokens: params.outputTokens,
  };

  if (params.capturedAskUser !== null) {
    const markedWaiting = await params.agentRepo.markWaitingInput(
      params.runId,
      params.userId,
      params.workspaceId,
      update,
    );
    if (!markedWaiting) {
      if (
        await params.agentRepo.isRunCancelled(
          params.runId,
          params.userId,
          params.workspaceId,
        )
      ) {
        return { status: 'cancelled', stepsUsed: params.stepsUsed };
      }
      return { status: 'skipped', reason: 'run_state_changed' };
    }

    await params.agentRepo.appendEvent(
      params.runId,
      params.userId,
      params.workspaceId,
      'run_waiting_input',
      {
        ...update,
        ask_user: params.capturedAskUser,
      },
    );

    return {
      status: 'waiting_input',
      stepsUsed: params.stepsUsed,
      assistantMessageId: params.assistantMessageId,
    };
  }

  const completed = await params.agentRepo.completeRun(
    params.runId,
    params.userId,
    params.workspaceId,
    update,
  );
  if (!completed) {
    if (
      await params.agentRepo.isRunCancelled(
        params.runId,
        params.userId,
        params.workspaceId,
      )
    ) {
      return { status: 'cancelled', stepsUsed: params.stepsUsed };
    }
    return { status: 'skipped', reason: 'run_state_changed' };
  }

  await params.agentRepo.appendEvent(
    params.runId,
    params.userId,
    params.workspaceId,
    'run_completed',
    update,
  );

  return {
    status: 'completed',
    stepsUsed: params.stepsUsed,
    assistantMessageId: params.assistantMessageId,
  };
}
