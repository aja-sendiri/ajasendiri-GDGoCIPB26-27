import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller';
import {
  isActiveRunStatus,
  isWaitingInputStatus,
  type AgentRunStatus,
  type ChatDraftSummary,
  type ChatMessageResource,
  type ChatTraceStep,
  type RunReasoningStep,
} from '../types/schema';
import { ChatDraftCard } from './chat-draft-card';
import { ChatMessageItem } from './chat-message-item';
import { ChatErrorAlert, ChatLoadingSpinner } from './chat-states';
import { ChatCancelledDivider, ChatTracePanel } from './chat-trace-panel';

export interface ChatThreadProps {
  readonly workspaceId: string | null;
  readonly messages: readonly ChatMessageResource[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onRetryStream: () => void;
  readonly runStatus: AgentRunStatus | null;
  readonly runId?: string | null;
  readonly wasQueued?: boolean;
  readonly traceSteps: readonly ChatTraceStep[];
  readonly reasoningSteps?: readonly RunReasoningStep[];
  readonly latestDrafts: readonly ChatDraftSummary[];
  readonly hasAskUser?: boolean;
  readonly streamError: string | null;
  readonly onDraftDecision: () => void;
}

function findLastAssistantIndex(messages: readonly ChatMessageResource[]): number {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === 'assistant') {
      return index;
    }
  }
  return -1;
}

export function ChatThread({
  workspaceId,
  messages,
  loading,
  error,
  onRetry,
  onRetryStream,
  runStatus,
  runId = null,
  wasQueued = false,
  traceSteps,
  reasoningSteps = [],
  latestDrafts,
  streamError,
  onDraftDecision,
}: ChatThreadProps) {
  if (loading && messages.length === 0) {
    return <ChatLoadingSpinner label="Memuat percakapan" />;
  }

  if (error !== null && messages.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-8">
        <ChatErrorAlert
          title="Percakapan gagal dimuat"
          message={error}
          onRetry={onRetry}
        />
      </div>
    );
  }

  const isRunning = isActiveRunStatus(runStatus);
  const isWaitingInput = isWaitingInputStatus(runStatus);
  const isCancelled = runStatus === 'cancelled';
  const lastAssistantIndex = findLastAssistantIndex(messages);
  const isLastMessageAssistant = messages[messages.length - 1]?.role === 'assistant';
  const hasTraceContent = traceSteps.length > 0 || reasoningSteps.length > 0;
  const showTraceAtBottom =
    isRunning ||
    (isCancelled && !isLastMessageAssistant) ||
    (isWaitingInput && !isLastMessageAssistant) ||
    (lastAssistantIndex === -1 && hasTraceContent);
  const hasTraceForLatestAssistant =
    !isRunning &&
    !showTraceAtBottom &&
    lastAssistantIndex !== -1 &&
    (hasTraceContent || isWaitingInput || isCancelled);

  return (
    <MessageScrollerProvider>
      <MessageScroller className="min-h-0 flex-1">
        <MessageScrollerViewport className="px-4 pt-6 pb-0">
          <MessageScrollerContent
            className="mx-auto w-full max-w-3xl gap-6"
            style={{ paddingBottom: 'calc(var(--chat-dock-height, 120px) + 24px)' }}
          >
            {messages.map((message, index) => {
              const isLatestAssistant =
                hasTraceForLatestAssistant && index === lastAssistantIndex;

              return (
                <MessageScrollerItem
                  key={message.id}
                  data-turn-id={message.role === 'user' ? message.id : undefined}
                  scrollAnchor={message.role === 'user'}
                  className="flex flex-col gap-3"
                >
                  {isLatestAssistant ? (
                    <ChatTracePanel
                      runStatus={runStatus}
                      runId={runId}
                      steps={traceSteps}
                      reasoningSteps={reasoningSteps}
                      wasQueued={wasQueued}
                    />
                  ) : null}
                  <ChatMessageItem message={message} />
                  {isLatestAssistant && latestDrafts.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      {latestDrafts.map((draft) => (
                        <ChatDraftCard
                          key={draft.draftId}
                          draft={draft}
                          workspaceId={workspaceId}
                          onDecisionComplete={onDraftDecision}
                        />
                      ))}
                    </div>
                  ) : null}
                </MessageScrollerItem>
              );
            })}

            {showTraceAtBottom ? (
              <MessageScrollerItem className="flex flex-col gap-3">
                <ChatTracePanel
                  runStatus={runStatus}
                  runId={runId}
                  steps={traceSteps}
                  reasoningSteps={reasoningSteps}
                  wasQueued={wasQueued}
                />
                {latestDrafts.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {latestDrafts.map((draft) => (
                      <ChatDraftCard
                        key={draft.draftId}
                        draft={draft}
                        workspaceId={workspaceId}
                        onDecisionComplete={onDraftDecision}
                      />
                    ))}
                  </div>
                ) : null}
              </MessageScrollerItem>
            ) : null}

            {isCancelled ? (
              <MessageScrollerItem>
                <ChatCancelledDivider />
              </MessageScrollerItem>
            ) : null}

            {streamError !== null ? (
              <MessageScrollerItem>
                <ChatErrorAlert
                  title="Koneksi pembaruan terganggu"
                  message={streamError}
                  onRetry={onRetryStream}
                />
              </MessageScrollerItem>
            ) : null}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton
          direction="end"
          aria-label="Lompat ke pesan terbaru"
          className="start-auto inset-s-auto end-4 z-30 size-9 translate-x-0 rounded-full shadow-md data-[direction=end]:bottom-[calc(var(--chat-dock-height,120px)+12px)] @[56rem]:data-[direction=end]:bottom-4"
        />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}
