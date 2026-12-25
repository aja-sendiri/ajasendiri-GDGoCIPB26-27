import type { AgentMode } from '../chat-policies.dto.js';
import type { AttachedContextFileSummary } from '../tools/file-context.dto.js';

export type AgentRunStatus =
  | 'queued'
  | 'running'
  | 'waiting_input'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface AgentRunRecord {
  readonly id: string;
  readonly conversation_id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly trigger_message_id: string | null;
  readonly assistant_message_id: string | null;
  readonly status: AgentRunStatus;
  readonly mode?: AgentMode | undefined;
  readonly provider: string | null;
  readonly model: string | null;
  readonly steps_used: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly error_message: string | null;
  readonly idempotency_key: string;
  readonly metadata: Record<string, unknown>;
  readonly started_at: string | null;
  readonly completed_at: string | null;
  readonly cancelled_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface AgentRunEventRecord {
  readonly id: string;
  readonly run_id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly seq: number;
  readonly event_type: string;
  readonly payload: Record<string, unknown>;
  readonly created_at: string;
}

export interface ToolCallRecord {
  readonly id: string;
  readonly run_id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly tool_call_id: string;
  readonly tool_name: string;
  readonly step_number: number;
  readonly status: 'pending' | 'completed' | 'failed';
  readonly args: Record<string, unknown>;
  readonly result_summary: Record<string, unknown> | null;
  readonly error_message: string | null;
  readonly latency_ms: number | null;
  readonly created_at: string;
}

export interface ChatMessageRecord {
  readonly id: string;
  readonly conversation_id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly role: 'user' | 'assistant' | 'system' | 'tool';
  readonly content: string;
  readonly parts: readonly Record<string, unknown>[];
  readonly metadata: Record<string, unknown>;
  readonly context_files?: readonly AttachedContextFileSummary[] | undefined;
  readonly idempotency_key: string | null;
  readonly created_at: string;
}

export interface RecordToolCallInput {
  readonly run_id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly tool_call_id: string;
  readonly tool_name: string;
  readonly step_number: number;
  readonly status: 'completed' | 'failed';
  readonly args: Record<string, unknown>;
  readonly result_summary: Record<string, unknown> | null;
  readonly error_message: string | null;
  readonly latency_ms: number;
}

export interface SaveAssistantMessageInput {
  readonly conversation_id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly content: string;
  readonly parts: readonly Record<string, unknown>[];
  readonly metadata: Record<string, unknown>;
  readonly idempotency_key: string;
}

export interface CompleteRunInput {
  readonly assistant_message_id: string;
  readonly steps_used: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
}

export interface ConversationTitleState {
  readonly id: string;
  readonly title: string | null;
  readonly metadata: Record<string, unknown>;
}

export interface AgentRunRepository {
  findRunById(
    runId: string,
    userId: string,
    workspaceId: string,
  ): Promise<AgentRunRecord | null>;
  claimRun(
    runId: string,
    userId: string,
    workspaceId: string,
    provider: string,
    model: string,
    allowReclaimRunning?: boolean,
  ): Promise<AgentRunRecord | null>;
  resetRunToQueued(runId: string, userId: string, workspaceId: string): Promise<boolean>;
  isRunCancelled(runId: string, userId: string, workspaceId: string): Promise<boolean>;
  appendEvent(
    runId: string,
    userId: string,
    workspaceId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<AgentRunEventRecord>;
  recordToolCall(entry: RecordToolCallInput): Promise<ToolCallRecord>;
  listConversationMessages(
    conversationId: string,
    userId: string,
    workspaceId: string,
    limit: number,
  ): Promise<ChatMessageRecord[]>;
  saveAssistantMessage(input: SaveAssistantMessageInput): Promise<ChatMessageRecord>;
  completeRun(
    runId: string,
    userId: string,
    workspaceId: string,
    update: CompleteRunInput,
  ): Promise<boolean>;
  markWaitingInput(
    runId: string,
    userId: string,
    workspaceId: string,
    update: CompleteRunInput,
  ): Promise<boolean>;
  failRun(
    runId: string,
    userId: string,
    workspaceId: string,
    sanitizedError: string,
    stepsUsed: number,
  ): Promise<boolean>;
  markCancelled(
    runId: string,
    userId: string,
    workspaceId: string,
    stepsUsed: number,
  ): Promise<boolean>;
  getConversationTitleState?(
    conversationId: string,
    userId: string,
    workspaceId: string,
  ): Promise<ConversationTitleState | null>;
  updateConversationTitle?(
    conversationId: string,
    userId: string,
    workspaceId: string,
    title: string,
    titleSource: 'ai',
  ): Promise<boolean>;
}
