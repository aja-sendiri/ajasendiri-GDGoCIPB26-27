import type { ToolSet } from 'ai';
import { sanitizeJobError } from '../../../jobs/postgres-job-queue.js';
import type { AgentRunRepository } from '../agent/agent.dto.js';

const MAX_LOGGED_VALUE_CHARS = 500;
const SENSITIVE_KEYS = new Set([
  'api_key',
  'apikey',
  'authorization',
  'content_hash',
  'password',
  'raw_text',
  'secret',
  'storage_path',
  'token',
  'access_token',
  'refresh_token',
]);

export interface ToolObserverContext {
  readonly runId: string;
  readonly userId: string;
  readonly workspaceId: string;
  readonly agentRepo: AgentRunRepository;
  readonly getCurrentStep: () => number;
}

function stripSensitiveFields(value: unknown, depth = 0): unknown {
  if (depth > 6) {
    return null;
  }
  if (typeof value === 'string') {
    return value.trim() === '' ? '' : sanitizeJobError(value, MAX_LOGGED_VALUE_CHARS);
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripSensitiveFields(item, depth + 1));
  }
  if (typeof value === 'object' && value !== null) {
    const cleaned: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        continue;
      }
      cleaned[key] = stripSensitiveFields(entry, depth + 1);
    }
    return cleaned;
  }
  return value;
}

function clampString(value: unknown, maxChars: number): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  return trimmed.length > maxChars ? `${trimmed.slice(0, maxChars - 3)}...` : trimmed;
}

function buildDraftSummaryForEvent(record: Record<string, unknown>): Record<string, unknown> {
  const base: Record<string, unknown> = {
    ok: record.ok === true,
  };
  if (typeof record.idempotent_replay === 'boolean') {
    base.idempotent_replay = record.idempotent_replay;
  }
  if (typeof record.draft_id === 'string') {
    base.draft_id = record.draft_id;
  }
  if (typeof record.action_type === 'string') {
    base.action_type = record.action_type;
  }
  const title = clampString(record.title, 120);
  if (title !== null) {
    base.title = title;
  }
  const summary = clampString(record.summary, 140);
  if (summary !== null) {
    base.summary = summary;
  }
  if (typeof record.status === 'string') {
    base.status = record.status;
  }
  const duplicateWarning = clampString(record.duplicate_warning, 120);
  base.duplicate_warning = duplicateWarning;
  if (typeof record.auto_approved === 'boolean') {
    base.auto_approved = record.auto_approved;
  }
  const errorText = clampString(record.error, 160);
  if (errorText !== null) {
    base.error = errorText;
  }
  const message = clampString(record.message, 120);
  if (message !== null && JSON.stringify({ ...base, message }).length <= MAX_LOGGED_VALUE_CHARS) {
    base.message = message;
  }
  if (JSON.stringify(base).length > MAX_LOGGED_VALUE_CHARS) {
    delete base.message;
  }
  if (JSON.stringify(base).length > MAX_LOGGED_VALUE_CHARS) {
    delete base.summary;
  }
  if (JSON.stringify(base).length > MAX_LOGGED_VALUE_CHARS) {
    delete base.duplicate_warning;
  }
  return base;
}

function buildAskUserSummaryForEvent(record: Record<string, unknown>): Record<string, unknown> {
  if (record.ok !== true) {
    return {
      ok: false,
      error: clampString(record.error, 200) ?? 'Parameter pertanyaan tidak valid.',
    };
  }

  const rawOptions = Array.isArray(record.options) ? record.options.slice(0, 6) : [];
  const options = rawOptions
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .map((entry) => {
      const label = clampString(entry.label, 120) ?? '';
      const description = clampString(entry.description, 200);
      return description !== null ? { label, description } : { label };
    })
    .filter((entry) => entry.label !== '');

  return {
    ok: true,
    question: clampString(record.question, 500) ?? '',
    context: clampString(record.context, 500),
    options,
    allow_free_text: record.allow_free_text !== false,
  };
}

export function summarizeToolResult(toolName: string, value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (toolName === 'create_action_draft') {
      return buildDraftSummaryForEvent(record);
    }
    if (toolName === 'ask_user') {
      return buildAskUserSummaryForEvent(record);
    }
  }
  return summarizeRecord(value);
}

export function summarizeRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    const text = String(value);
    return { value: text.trim() === '' ? '' : sanitizeJobError(text, MAX_LOGGED_VALUE_CHARS) };
  }

  const cleaned = stripSensitiveFields(value);
  const serialized = JSON.stringify(cleaned);
  if (serialized.length <= MAX_LOGGED_VALUE_CHARS) {
    return cleaned as Record<string, unknown>;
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
        const resultSummary = summarizeToolResult(toolName, result);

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
            result_summary: resultSummary,
          },
        );

        if (toolName === 'ask_user' && resultSummary.ok === true) {
          await context.agentRepo.appendEvent(
            context.runId,
            context.userId,
            context.workspaceId,
            'ask_user_requested',
            {
              tool_call_id: toolCallId,
              step_number: stepNumber,
              question: resultSummary.question,
              context: resultSummary.context,
              options: resultSummary.options,
              allow_free_text: resultSummary.allow_free_text,
            },
          );
        }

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
            error_message: errorMessage,
            error: errorMessage,
          },
        );

        throw error;
      }
    },
  } as ToolSet[string];
}
