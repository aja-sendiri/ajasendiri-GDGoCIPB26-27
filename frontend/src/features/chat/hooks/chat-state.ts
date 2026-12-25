import {
  askUserPayloadSchema,
  extractDraftIdFromSummary,
  type AgentRunStatus,
  type AskUserPayload,
  type AttachedContextFile,
  type ChatMessageResource,
  type ChatTraceStep,
  type ConversationResource,
  type RunEventSsePayload,
  type RunReasoningStep,
} from '../types/schema';

export const CHAT_RAIL_STORAGE_KEY = 'artha.chat.rail.open';

export function readRailOpenPreference(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    const raw = window.localStorage.getItem(CHAT_RAIL_STORAGE_KEY);
    if (raw === '0' || raw === 'false') {
      return false;
    }
    if (raw === '1' || raw === 'true') {
      return true;
    }
    return true;
  } catch {
    return true;
  }
}

export function writeRailOpenPreference(isOpen: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(CHAT_RAIL_STORAGE_KEY, isOpen ? '1' : '0');
  } catch {
    return;
  }
}

export function filterConversationsByQuery(
  conversations: readonly ConversationResource[],
  searchQuery: string,
): readonly ConversationResource[] {
  const normalized = searchQuery.trim().toLowerCase();
  if (normalized === '') {
    return conversations;
  }
  return conversations.filter((conversation) => {
    const title = (conversation.title ?? 'Percakapan baru').toLowerCase();
    return title.includes(normalized);
  });
}

export function upsertConversation(
  conversations: readonly ConversationResource[],
  nextItem: ConversationResource,
): readonly ConversationResource[] {
  const filtered = conversations.filter((item) => item.id !== nextItem.id);
  return [nextItem, ...filtered].sort((left, right) =>
    right.updated_at.localeCompare(left.updated_at),
  );
}

export interface UndoChatResult {
  readonly remainingMessages: readonly ChatMessageResource[];
  readonly restoredContent: string | null;
}

export function undoMessagesFromId(
  messages: readonly ChatMessageResource[],
  messageId: string,
): UndoChatResult {
  const targetIndex = messages.findIndex(
    (message) => message.id === messageId && message.role === 'user',
  );
  if (targetIndex === -1) {
    return {
      remainingMessages: messages,
      restoredContent: null,
    };
  }
  return {
    remainingMessages: messages.slice(0, targetIndex),
    restoredContent: messages[targetIndex]?.content ?? null,
  };
}

export function appendOptimisticUserMessage(
  messages: readonly ChatMessageResource[],
  conversationId: string,
  messageId: string,
  content: string,
  contextFiles: readonly AttachedContextFile[] = [],
): readonly ChatMessageResource[] {
  if (messages.some((message) => message.id === messageId)) {
    return messages;
  }
  const optimistic: ChatMessageResource = {
    id: messageId,
    conversation_id: conversationId,
    role: 'user',
    content,
    parts: [{ type: 'text', text: content }],
    context_files: [...contextFiles],
    created_at: new Date().toISOString(),
  };
  return [...messages, optimistic];
}

export const OPTIMISTIC_MESSAGE_ID_PREFIX = 'optimistic-';

export function buildOptimisticMessageId(idempotencyKey: string): string {
  return `${OPTIMISTIC_MESSAGE_ID_PREFIX}${idempotencyKey}`;
}

export function isOptimisticMessage(message: ChatMessageResource): boolean {
  return message.id.startsWith(OPTIMISTIC_MESSAGE_ID_PREFIX);
}

export function findLastConfirmedMessage(
  messages: readonly ChatMessageResource[],
): ChatMessageResource | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message !== undefined && !isOptimisticMessage(message)) {
      return message;
    }
  }
  return undefined;
}

export const PENDING_NEW_CONVERSATION_ID = 'pending-conversation';
export const MAX_CONVERSATION_TITLE_CHARS = 100;

export function rebindMessageConversationId(
  messages: readonly ChatMessageResource[],
  messageId: string,
  conversationId: string,
): readonly ChatMessageResource[] {
  return messages.map((message) =>
    message.id === messageId
      ? { ...message, conversation_id: conversationId }
      : message,
  );
}

export function removeMessageById(
  messages: readonly ChatMessageResource[],
  messageId: string,
): readonly ChatMessageResource[] {
  return messages.filter((message) => message.id !== messageId);
}

function readStringField(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function readNumberField(payload: Record<string, unknown>, key: string): number | null {
  const value = payload[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readRecordField(
  payload: Record<string, unknown>,
  key: string,
): Record<string, unknown> | null {
  const value = payload[key];
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export interface StreamEventReduceResult {
  readonly steps: readonly ChatTraceStep[];
  readonly statusOverride: AgentRunStatus | null;
  readonly draftIdCreated: string | null;
  readonly askUserRequested: AskUserPayload | null;
  readonly conversationUpdatedTitle: string | null;
  readonly reasoningStep: RunReasoningStep | null;
}

export function upsertReasoningStep(
  current: readonly RunReasoningStep[],
  next: RunReasoningStep,
): readonly RunReasoningStep[] {
  const byStep = new Map<number, string>();
  for (const entry of current) {
    byStep.set(entry.step_number, entry.text);
  }
  byStep.set(next.step_number, next.text);
  return Array.from(byStep.entries())
    .sort(([a], [b]) => a - b)
    .map(([step_number, text]) => ({ step_number, text }));
}

function reduceResult(
  steps: readonly ChatTraceStep[],
  overrides: Partial<Omit<StreamEventReduceResult, 'steps'>> = {},
): StreamEventReduceResult {
  return {
    steps,
    statusOverride: overrides.statusOverride ?? null,
    draftIdCreated: overrides.draftIdCreated ?? null,
    askUserRequested: overrides.askUserRequested ?? null,
    conversationUpdatedTitle: overrides.conversationUpdatedTitle ?? null,
    reasoningStep: overrides.reasoningStep ?? null,
  };
}

export function applyRunEventToTraceSteps(
  currentSteps: readonly ChatTraceStep[],
  event: RunEventSsePayload,
): StreamEventReduceResult {
  const { event_type: eventType, payload } = event;

  if (eventType === 'conversation_updated') {
    const rawTitle = readStringField(payload, 'title');
    const clampedTitle =
      rawTitle !== null ? rawTitle.slice(0, MAX_CONVERSATION_TITLE_CHARS).trim() : null;
    return reduceResult(currentSteps, {
      conversationUpdatedTitle: clampedTitle !== null && clampedTitle !== '' ? clampedTitle : null,
    });
  }
  if (eventType === 'run_started') {
    return reduceResult(currentSteps, { statusOverride: 'running' });
  }
  if (eventType === 'run_completed') {
    return reduceResult(currentSteps, { statusOverride: 'completed' });
  }
  if (eventType === 'run_waiting_input') {
    const parsedAsk = askUserPayloadSchema.safeParse(payload.ask_user);
    return reduceResult(currentSteps, {
      statusOverride: 'waiting_input',
      askUserRequested: parsedAsk.success ? parsedAsk.data : null,
    });
  }
  if (eventType === 'run_failed') {
    return reduceResult(currentSteps, { statusOverride: 'failed' });
  }
  if (eventType === 'run_cancelled') {
    return reduceResult(currentSteps, { statusOverride: 'cancelled' });
  }
  if (eventType === 'step_completed') {
    const stepNumber = readNumberField(payload, 'step_number');
    const reasoning = readStringField(payload, 'reasoning');
    if (
      stepNumber !== null &&
      Number.isInteger(stepNumber) &&
      stepNumber >= 1 &&
      reasoning !== null
    ) {
      return reduceResult(currentSteps, {
        reasoningStep: { step_number: stepNumber, text: reasoning },
      });
    }
    return reduceResult(currentSteps);
  }
  if (eventType === 'ask_user_requested') {
    const parsedAsk = askUserPayloadSchema.safeParse(payload);
    return reduceResult(currentSteps, {
      askUserRequested: parsedAsk.success ? parsedAsk.data : null,
    });
  }

  if (eventType === 'tool_call_started') {
    const toolCallId =
      readStringField(payload, 'tool_call_id') ?? `event-${event.seq}`;
    const toolName = readStringField(payload, 'tool_name') ?? 'tool';
    const stepNumber = readNumberField(payload, 'step_number') ?? currentSteps.length + 1;

    const existingIndex = currentSteps.findIndex(
      (step) => step.toolCallId === toolCallId,
    );
    const nextStep: ChatTraceStep = {
      id: toolCallId,
      toolCallId,
      toolName,
      stepNumber,
      status: 'running',
      latencyMs: null,
      errorMessage: null,
      resultSummary: null,
    };
    if (existingIndex === -1) {
      return reduceResult([...currentSteps, nextStep], { statusOverride: 'running' });
    }
    const updated = [...currentSteps];
    updated[existingIndex] = nextStep;
    return reduceResult(updated, { statusOverride: 'running' });
  }

  if (eventType === 'tool_call_completed' || eventType === 'tool_call_failed') {
    const toolCallId =
      readStringField(payload, 'tool_call_id') ?? `event-${event.seq}`;
    const toolName = readStringField(payload, 'tool_name') ?? 'tool';
    const stepNumber = readNumberField(payload, 'step_number') ?? currentSteps.length + 1;
    const latencyMs = readNumberField(payload, 'latency_ms');
    const errorMessage =
      readStringField(payload, 'error_message') ?? readStringField(payload, 'error');
    const resultSummary = readRecordField(payload, 'result_summary');
    const isFailed = eventType === 'tool_call_failed';

    const nextStep: ChatTraceStep = {
      id: toolCallId,
      toolCallId,
      toolName,
      stepNumber,
      status: isFailed ? 'failed' : 'completed',
      latencyMs,
      errorMessage,
      resultSummary,
    };

    const existingIndex = currentSteps.findIndex(
      (step) => step.toolCallId === toolCallId,
    );
    const nextSteps =
      existingIndex === -1
        ? [...currentSteps, nextStep]
        : currentSteps.map((step, index) => (index === existingIndex ? nextStep : step));

    const draftIdCreated =
      !isFailed && toolName === 'create_action_draft'
        ? extractDraftIdFromSummary(resultSummary)
        : null;

    const askUserParsed =
      !isFailed && toolName === 'ask_user' && resultSummary !== null && resultSummary.ok === true
        ? askUserPayloadSchema.safeParse(resultSummary)
        : null;

    return reduceResult(nextSteps, {
      statusOverride: 'running',
      draftIdCreated,
      askUserRequested: askUserParsed?.success ? askUserParsed.data : null,
    });
  }

  return reduceResult(currentSteps);
}
