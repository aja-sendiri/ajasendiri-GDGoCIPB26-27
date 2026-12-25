import type { JobQueue } from '../../jobs/job-queue.dto.js';
import type { AgentMode } from './chat-policies.dto.js';
import type {
  AgentRunEventRecord,
  AgentRunRecord,
  AgentRunStatus,
  ChatMessageRecord,
  ToolCallRecord,
} from './agent/agent.dto.js';

export interface ConversationRecord {
  readonly id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly title: string | null;
  readonly status: 'active' | 'archived';
  readonly mode?: AgentMode | undefined;
  readonly metadata: Record<string, unknown>;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CreateConversationDto {
  readonly title: string | null;
}

export interface RenameConversationDto {
  readonly title: string;
}

export interface ChatAutocompleteDto {
  readonly text: string;
  readonly conversation_id?: string | undefined;
}

export interface EnqueueMessageDto {
  readonly conversation_id: string;
  readonly content: string;
  readonly idempotency_key: string;
  readonly mode?: AgentMode | undefined;
  readonly context_file_ids?: readonly string[] | undefined;
  readonly skill_ids?: readonly string[] | undefined;
}

export interface EnqueueMessageResult {
  readonly conversation_id: string;
  readonly message_id: string;
  readonly run_id: string;
  readonly status: AgentRunStatus;
  readonly mode?: AgentMode | undefined;
  readonly idempotent_replay: boolean;
}

export interface ConversationDetailRecord {
  readonly conversation: ConversationRecord;
  readonly messages: ChatMessageRecord[];
  readonly latestRun: AgentRunRecord | null;
}

export interface RunReasoningStep {
  readonly step_number: number;
  readonly text: string;
}

export interface RunDetailRecord {
  readonly run: AgentRunRecord;
  readonly toolCalls: ToolCallRecord[];
  readonly reasoningSteps?: RunReasoningStep[] | undefined;
}

export interface ChatRepository {
  createConversation(
    userId: string,
    workspaceId: string,
    title: string | null,
  ): Promise<ConversationRecord>;
  listConversations(
    userId: string,
    workspaceId: string,
    limit: number,
  ): Promise<ConversationRecord[]>;
  findConversationById(
    id: string,
    userId: string,
    workspaceId: string,
  ): Promise<ConversationRecord | null>;
  renameConversation?(
    id: string,
    userId: string,
    workspaceId: string,
    title: string,
  ): Promise<ConversationRecord | null>;
  listMessages(
    conversationId: string,
    userId: string,
    workspaceId: string,
    limit: number,
  ): Promise<ChatMessageRecord[]>;
  findLatestRunForConversation(
    conversationId: string,
    userId: string,
    workspaceId: string,
  ): Promise<AgentRunRecord | null>;
  findExistingRunByIdempotencyKey(
    userId: string,
    workspaceId: string,
    idempotencyKey: string,
  ): Promise<AgentRunRecord | null>;
  countRunsSince(userId: string, sinceIso: string): Promise<number>;
  enqueueMessageRunAtomic(
    userId: string,
    workspaceId: string,
    input: EnqueueMessageDto,
    jobQueue: JobQueue,
    rateLimits?: { readonly dailyLimit: number; readonly burstLimitPerMin: number },
  ): Promise<EnqueueMessageResult>;
  findRunById(
    runId: string,
    userId: string,
    workspaceId: string,
  ): Promise<AgentRunRecord | null>;
  listToolCallsForRun(
    runId: string,
    userId: string,
    workspaceId: string,
  ): Promise<ToolCallRecord[]>;
  cancelRun(
    runId: string,
    userId: string,
    workspaceId: string,
  ): Promise<AgentRunRecord | null>;
  listRunEventsAfter(
    runId: string,
    userId: string,
    workspaceId: string,
    afterSeq: number,
    limit: number,
  ): Promise<AgentRunEventRecord[]>;
}
