import type { ToolSet } from 'ai';
import { sanitizeJobError } from '../../../jobs/postgres-job-queue.js';
import type { AgentRunRepository } from './agent.dto.js';

const MAX_LOGGED_VALUE_CHARS = 500;

export interface ToolObserverContext {
  readonly runId: string;
  readonly userId: string;
  readonly workspaceId: string;
  readonly agentRepo: AgentRunRepository;
  readonly getCurrentStep: () => number;
}

export function summarizeRecord(value: unknown): Record<string, unknown> {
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

export function wrapToolForObservability(
  toolName: string,
  originalTool: ToolSet[string],
  context: ToolObserverContext,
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
        context.workspaceId,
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
          workspace_id: context.workspaceId,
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
          context.workspaceId,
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
          workspace_id: context.workspaceId,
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
          context.workspaceId,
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
