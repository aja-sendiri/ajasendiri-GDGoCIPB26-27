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

function readStringField(
  payload: Record<string, unknown>,
  key: string,
): string | null {
  const value = payload[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function readNumberField(
  payload: Record<string, unknown>,
  key: string,
): number | null {
  const value = payload[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readRecordField(
  payload: Record<string, unknown>,
  key: string,
): Record<string, unknown> | null {
  const value = payload[key];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

export interface StreamEventReduceResult {
  readonly steps: readonly ChatTraceStep[];
  readonly statusOverride: AgentRunStatus | null;
  readonly draftIdCreated: string | null;
  readonly askUserRequested: AskUserPayload | null;
}

export function applyRunEventToTraceSteps(
  currentSteps: readonly ChatTraceStep[],
  event: RunEventSsePayload,
): StreamEventReduceResult {
  const { event_type: eventType, payload } = event;

  if (eventType === 'run_started') {
    return {
      steps: currentSteps,
      statusOverride: 'running',
      draftIdCreated: null,
      askUserRequested: null,
    };
  }

  if (eventType === 'run_completed') {
    return {
      steps: currentSteps,
      statusOverride: 'completed',
      draftIdCreated: null,
      askUserRequested: null,
    };
  }

  if (eventType === 'run_failed') {
    return {
      steps: currentSteps,
      statusOverride: 'failed',
      draftIdCreated: null,
      askUserRequested: null,
    };
  }

  if (eventType === 'run_cancelled') {
    return {
      steps: currentSteps,
      statusOverride: 'cancelled',
      draftIdCreated: null,
      askUserRequested: null,
    };
  }

  if (eventType === 'ask_user_requested') {
    const parsedAsk = askUserPayloadSchema.safeParse(payload);
    return {
      steps: currentSteps,
      statusOverride: null,
      draftIdCreated: null,
      askUserRequested: parsedAsk.success ? parsedAsk.data : null,
    };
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
      return {
        steps: [...currentSteps, nextStep],
        statusOverride: 'running',
        draftIdCreated: null,
        askUserRequested: null,
      };
    }
    const updated = [...currentSteps];
    updated[existingIndex] = nextStep;
    return {
      steps: updated,
      statusOverride: 'running',
      draftIdCreated: null,
      askUserRequested: null,
    };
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

    return {
      steps: nextSteps,
      statusOverride: 'running',
      draftIdCreated,
      askUserRequested: askUserParsed?.success ? askUserParsed.data : null,
    };
  }

  return {
    steps: currentSteps,
    statusOverride: null,
    draftIdCreated: null,
    askUserRequested: null,
  };
}
