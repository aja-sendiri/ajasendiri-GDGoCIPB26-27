import { z } from 'zod';

export const AGENT_RUN_STATUSES = [
  'queued',
  'running',
  'waiting_input',
  'completed',
  'failed',
  'cancelled',
] as const;

export const agentRunStatusSchema = z.enum(AGENT_RUN_STATUSES);
export type AgentRunStatus = z.infer<typeof agentRunStatusSchema>;

export const AGENT_MODES = ['plan', 'manual', 'auto', 'allow'] as const;
export const agentModeSchema = z.enum(AGENT_MODES);
export type AgentMode = z.infer<typeof agentModeSchema>;

export const attachedContextFileSchema = z.object({
  id: z.string().min(1),
  file_name: z.string(),
  mime_type: z.string().nullable(),
  source_type: z.enum(['xlsx', 'pdf', 'image', 'zip', 'chat_text']),
  size_bytes: z.number().nullable(),
});

export type AttachedContextFile = z.infer<typeof attachedContextFileSchema>;

export const askUserOptionSchema = z.object({
  label: z.string().min(1),
  description: z.string().nullable().optional(),
});

export const askUserPayloadSchema = z.object({
  question: z.string().min(1),
  context: z.string().nullable().optional(),
  options: z.array(askUserOptionSchema).default([]),
  allow_free_text: z.boolean().default(true),
});

export type AskUserOption = z.infer<typeof askUserOptionSchema>;
export type AskUserPayload = z.infer<typeof askUserPayloadSchema>;

export const conversationResourceSchema = z.object({
  id: z.string().min(1),
  title: z.string().nullable(),
  status: z.enum(['active', 'archived']),
  mode: agentModeSchema.optional().default('manual'),
  created_at: z.string(),
  updated_at: z.string(),
});

export type ConversationResource = z.infer<typeof conversationResourceSchema>;

export const conversationsListResourceSchema = z.object({
  items: z.array(conversationResourceSchema),
});

export type ConversationsListResource = z.infer<typeof conversationsListResourceSchema>;

export const chatMessageResourceSchema = z.object({
  id: z.string().min(1),
  conversation_id: z.string().min(1),
  role: z.enum(['user', 'assistant', 'system', 'tool']),
  content: z.string(),
  parts: z.array(z.record(z.string(), z.unknown())),
  metadata: z.record(z.string(), z.unknown()).optional(),
  context_files: z.array(attachedContextFileSchema).optional().default([]),
  created_at: z.string(),
});

export type ChatMessageResource = z.infer<typeof chatMessageResourceSchema>;

export const agentRunResourceSchema = z.object({
  id: z.string().min(1),
  conversation_id: z.string().min(1),
  trigger_message_id: z.string().nullable(),
  assistant_message_id: z.string().nullable(),
  status: agentRunStatusSchema,
  mode: agentModeSchema.optional().default('manual'),
  steps_used: z.number().int().nonnegative(),
  input_tokens: z.number().int().nonnegative(),
  output_tokens: z.number().int().nonnegative(),
  error_message: z.string().nullable(),
  started_at: z.string().nullable(),
  completed_at: z.string().nullable(),
  cancelled_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type AgentRunResource = z.infer<typeof agentRunResourceSchema>;

export const toolCallResourceSchema = z.object({
  id: z.string().min(1),
  tool_call_id: z.string().min(1),
  tool_name: z.string().min(1),
  step_number: z.number().int().nonnegative(),
  status: z.enum(['pending', 'completed', 'failed']),
  result_summary: z.record(z.string(), z.unknown()).nullable(),
  error_message: z.string().nullable(),
  latency_ms: z.number().nullable(),
  created_at: z.string(),
});

export type ToolCallResource = z.infer<typeof toolCallResourceSchema>;

export const conversationDetailResourceSchema = z.object({
  conversation: conversationResourceSchema,
  messages: z.array(chatMessageResourceSchema),
  latest_run: agentRunResourceSchema.nullable(),
  session_allowed_action_types: z.array(z.string()).optional(),
});

export type ConversationDetailResource = z.infer<typeof conversationDetailResourceSchema>;

export const runReasoningStepSchema = z.object({
  step_number: z.number().int().positive(),
  text: z.string().min(1),
});
export type RunReasoningStep = z.infer<typeof runReasoningStepSchema>;

export const runDetailResourceSchema = z.object({
  run: agentRunResourceSchema,
  tool_calls: z.array(toolCallResourceSchema),
  reasoning_steps: z.array(runReasoningStepSchema).optional().default([]),
});

export type RunDetailResource = z.infer<typeof runDetailResourceSchema>;

export const enqueueMessageResourceSchema = z.object({
  conversation_id: z.string().min(1),
  message_id: z.string().min(1),
  run_id: z.string().min(1),
  status: agentRunStatusSchema,
  mode: agentModeSchema.optional().default('manual'),
});

export type EnqueueMessageResource = z.infer<typeof enqueueMessageResourceSchema>;

export const workspaceActionPolicySchema = z.object({
  id: z.string().min(1),
  action_type: z.string().min(1),
  allow_mode: z.literal('always'),
  created_at: z.string(),
  updated_at: z.string(),
});

export type WorkspaceActionPolicy = z.infer<typeof workspaceActionPolicySchema>;

export const workspacePoliciesListSchema = z.object({
  items: z.array(workspaceActionPolicySchema),
});

export type WorkspacePoliciesList = z.infer<typeof workspacePoliciesListSchema>;

export const runEventSsePayloadSchema = z.object({
  seq: z.number().int().nonnegative(),
  event_type: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  created_at: z.string(),
});

export type RunEventSsePayload = z.infer<typeof runEventSsePayloadSchema>;

export const sseReconnectPayloadSchema = z.object({
  last_seq: z.number().int().nonnegative(),
});

export const sseDonePayloadSchema = z.object({
  status: agentRunStatusSchema,
  last_seq: z.number().int().nonnegative(),
});

export interface ChatDraftSummary {
  readonly draftId: string;
  readonly actionType: string | null;
  readonly title: string | null;
  readonly summary: string | null;
  readonly status?: string | null;
  readonly duplicateWarning?: string | null;
  readonly autoApproved?: boolean;
}

export interface ChatTraceStep {
  readonly id: string;
  readonly toolCallId: string;
  readonly toolName: string;
  readonly stepNumber: number;
  readonly status: 'running' | 'completed' | 'failed';
  readonly latencyMs: number | null;
  readonly errorMessage: string | null;
  readonly resultSummary: Record<string, unknown> | null;
}

export const CONTEXT_SOURCE_TYPES = ['xlsx', 'pdf', 'image', 'zip', 'chat_text'] as const;
export const contextSourceTypeSchema = z.enum(CONTEXT_SOURCE_TYPES);
export type ContextSourceType = z.infer<typeof contextSourceTypeSchema>;

export const CONTEXT_AI_STATUSES = ['pending', 'processing', 'completed', 'failed'] as const;
export const contextAiStatusSchema = z.enum(CONTEXT_AI_STATUSES);
export type ContextAiStatus = z.infer<typeof contextAiStatusSchema>;

export const CONTEXT_FILE_SCOPES = ['library', 'chat'] as const;
export const contextFileScopeSchema = z.enum(CONTEXT_FILE_SCOPES);
export type ContextFileScope = z.infer<typeof contextFileScopeSchema>;

export const contextFileResourceSchema = z.object({
  id: z.string().min(1),
  workspace_id: z.string().nullable(),
  file_name: z.string(),
  source_type: contextSourceTypeSchema,
  storage_path: z.string().nullable(),
  mime_type: z.string().nullable(),
  file_size: z.number().nullable(),
  content_hash: z.string(),
  scope: contextFileScopeSchema.optional(),
  ai_status: contextAiStatusSchema,
  error_message: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type ContextFileResource = z.infer<typeof contextFileResourceSchema>;

export const contextCreateResourceSchema = z.object({
  item: contextFileResourceSchema,
  is_duplicate: z.boolean(),
  duplicate_warning: z.string().nullable(),
  duplicate_of_id: z.string().nullable(),
});

export type ContextCreateResource = z.infer<typeof contextCreateResourceSchema>;

export const contextsListResourceSchema = z.object({
  items: z.array(contextFileResourceSchema),
  total: z.number().int().nonnegative().optional(),
  limit: z.number().int().nonnegative().optional(),
  offset: z.number().int().nonnegative().optional(),
});

export type ContextsListResource = z.infer<typeof contextsListResourceSchema>;

export const contextDownloadResourceSchema = z.object({
  url: z.string().min(1),
  expires_in: z.number().int().positive(),
  file_name: z.string().min(1),
});

export type ContextDownloadResource = z.infer<typeof contextDownloadResourceSchema>;

export const chatAutocompleteResourceSchema = z.object({
  suggestions: z.array(z.string()),
});

export type ChatAutocompleteResource = z.infer<typeof chatAutocompleteResourceSchema>;

export function isConversationResource(value: unknown): value is ConversationResource {
  return conversationResourceSchema.safeParse(value).success;
}

export function isConversationsListResource(
  value: unknown,
): value is ConversationsListResource {
  return conversationsListResourceSchema.safeParse(value).success;
}

export function isConversationDetailResource(
  value: unknown,
): value is ConversationDetailResource {
  return conversationDetailResourceSchema.safeParse(value).success;
}

export function isRunDetailResource(value: unknown): value is RunDetailResource {
  return runDetailResourceSchema.safeParse(value).success;
}

export function isAgentRunResource(value: unknown): value is AgentRunResource {
  return agentRunResourceSchema.safeParse(value).success;
}

export function isEnqueueMessageResource(
  value: unknown,
): value is EnqueueMessageResource {
  return enqueueMessageResourceSchema.safeParse(value).success;
}

export function isWorkspacePoliciesList(
  value: unknown,
): value is WorkspacePoliciesList {
  return workspacePoliciesListSchema.safeParse(value).success;
}

export function isContextCreateResource(
  value: unknown,
): value is ContextCreateResource {
  return contextCreateResourceSchema.safeParse(value).success;
}

export function isContextsListResource(value: unknown): value is ContextsListResource {
  return contextsListResourceSchema.safeParse(value).success;
}

export function isContextDownloadResource(value: unknown): value is ContextDownloadResource {
  return contextDownloadResourceSchema.safeParse(value).success;
}

export function isChatAutocompleteResource(value: unknown): value is ChatAutocompleteResource {
  return chatAutocompleteResourceSchema.safeParse(value).success;
}

export function isNullData(value: unknown): value is null {
  return value === null;
}

export function isActiveRunStatus(status: AgentRunStatus | null | undefined): boolean {
  return status === 'queued' || status === 'running';
}

export function isWaitingInputStatus(status: AgentRunStatus | null | undefined): boolean {
  return status === 'waiting_input';
}

export function extractDraftIdFromSummary(
  summary: Record<string, unknown> | null | undefined,
): string | null {
  const direct = summary?.draft_id;
  return typeof direct === 'string' && z.uuid().safeParse(direct.trim()).success
    ? direct.trim()
    : null;
}

export function extractAskUserFromMetadata(
  metadata: Record<string, unknown> | null | undefined,
): AskUserPayload | null {
  if (metadata === null || metadata === undefined) return null;
  const parsed = askUserPayloadSchema.safeParse(metadata.ask_user);
  return parsed.success ? parsed.data : null;
}
