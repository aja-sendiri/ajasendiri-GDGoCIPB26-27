import type { AgentMode, WorkspaceActionPolicyRecord } from './chat-policies.dto.js';
import type {
  AgentRunEventRecord,
  AgentRunRecord,
  AgentRunStatus,
  ChatMessageRecord,
  ToolCallRecord,
} from './agent/agent.dto.js';
import type {
  ConversationDetailRecord,
  ConversationRecord,
  EnqueueMessageResult,
  RunDetailRecord,
  RunReasoningStep,
} from './chat.dto.js';
import type { AttachedContextFileSummary } from './tools/file-context.dto.js';

export interface ConversationResource {
  readonly id: string;
  readonly title: string | null;
  readonly status: 'active' | 'archived';
  readonly mode: AgentMode;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ChatMessageResource {
  readonly id: string;
  readonly conversation_id: string;
  readonly role: 'user' | 'assistant' | 'system' | 'tool';
  readonly content: string;
  readonly parts: readonly Record<string, unknown>[];
  readonly metadata?: Record<string, unknown> | undefined;
  readonly context_files: readonly AttachedContextFileSummary[];
  readonly created_at: string;
}

export interface AgentRunResource {
  readonly id: string;
  readonly conversation_id: string;
  readonly trigger_message_id: string | null;
  readonly assistant_message_id: string | null;
  readonly status: AgentRunStatus;
  readonly mode: AgentMode;
  readonly steps_used: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly error_message: string | null;
  readonly started_at: string | null;
  readonly completed_at: string | null;
  readonly cancelled_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ToolCallResource {
  readonly id: string;
  readonly tool_call_id: string;
  readonly tool_name: string;
  readonly step_number: number;
  readonly status: 'pending' | 'completed' | 'failed';
  readonly result_summary: Record<string, unknown> | null;
  readonly error_message: string | null;
  readonly latency_ms: number | null;
  readonly created_at: string;
}

export interface ConversationDetailResource {
  readonly conversation: ConversationResource;
  readonly messages: ChatMessageResource[];
  readonly latest_run: AgentRunResource | null;
}

export interface RunDetailResource {
  readonly run: AgentRunResource;
  readonly tool_calls: ToolCallResource[];
  readonly reasoning_steps: RunReasoningStep[];
}

export interface EnqueueMessageResource {
  readonly conversation_id: string;
  readonly message_id: string;
  readonly run_id: string;
  readonly status: AgentRunStatus;
  readonly mode: AgentMode;
}

export interface WorkspaceActionPolicyResource {
  readonly id: string;
  readonly action_type: WorkspaceActionPolicyRecord['action_type'];
  readonly allow_mode: 'always';
  readonly created_at: string;
  readonly updated_at: string;
}

export interface RunEventSsePayload {
  readonly seq: number;
  readonly event_type: string;
  readonly payload: Record<string, unknown>;
  readonly created_at: string;
}

function extractSafeMessageMetadata(
  metadata: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (
    'ask_user' in metadata &&
    typeof metadata.ask_user === 'object' &&
    metadata.ask_user !== null &&
    !Array.isArray(metadata.ask_user)
  ) {
    return { ask_user: metadata.ask_user };
  }
  return undefined;
}

export function toConversationResource(row: ConversationRecord): ConversationResource {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    mode: row.mode ?? 'manual',
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function toConversationsListResource(
  rows: readonly ConversationRecord[],
): { readonly items: ConversationResource[] } {
  return {
    items: rows.map(toConversationResource),
  };
}

export function toChatMessageResource(row: ChatMessageRecord): ChatMessageResource {
  const safeMetadata = extractSafeMessageMetadata(row.metadata);
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    role: row.role,
    content: row.content,
    parts: row.parts,
    ...(safeMetadata !== undefined ? { metadata: safeMetadata } : {}),
    context_files: row.context_files ?? [],
    created_at: row.created_at,
  };
}

export function toAgentRunResource(row: AgentRunRecord): AgentRunResource {
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    trigger_message_id: row.trigger_message_id,
    assistant_message_id: row.assistant_message_id,
    status: row.status,
    mode: row.mode ?? 'manual',
    steps_used: row.steps_used,
    input_tokens: row.input_tokens,
    output_tokens: row.output_tokens,
    error_message: row.error_message,
    started_at: row.started_at,
    completed_at: row.completed_at,
    cancelled_at: row.cancelled_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function toToolCallResource(row: ToolCallRecord): ToolCallResource {
  return {
    id: row.id,
    tool_call_id: row.tool_call_id,
    tool_name: row.tool_name,
    step_number: row.step_number,
    status: row.status,
    result_summary: row.result_summary,
    error_message: row.error_message,
    latency_ms: row.latency_ms,
    created_at: row.created_at,
  };
}

export function toConversationDetailResource(
  detail: ConversationDetailRecord,
): ConversationDetailResource {
  return {
    conversation: toConversationResource(detail.conversation),
    messages: detail.messages.map(toChatMessageResource),
    latest_run: detail.latestRun !== null ? toAgentRunResource(detail.latestRun) : null,
  };
}

export function toRunDetailResource(detail: RunDetailRecord): RunDetailResource {
  return {
    run: toAgentRunResource(detail.run),
    tool_calls: detail.toolCalls.map(toToolCallResource),
    reasoning_steps: detail.reasoningSteps ?? [],
  };
}

export function toEnqueueMessageResource(
  result: EnqueueMessageResult,
): EnqueueMessageResource {
  return {
    conversation_id: result.conversation_id,
    message_id: result.message_id,
    run_id: result.run_id,
    status: result.status,
    mode: result.mode ?? 'manual',
  };
}

export function toWorkspacePoliciesListResource(
  rows: readonly WorkspaceActionPolicyRecord[],
): { readonly items: WorkspaceActionPolicyResource[] } {
  return {
    items: rows.map((row) => ({
      id: row.id,
      action_type: row.action_type,
      allow_mode: row.allow_mode,
      created_at: row.created_at,
      updated_at: row.updated_at,
    })),
  };
}

export function toRunEventSsePayload(event: AgentRunEventRecord): RunEventSsePayload {
  return {
    seq: event.seq,
    event_type: event.event_type,
    payload: event.payload,
    created_at: event.created_at,
  };
}
