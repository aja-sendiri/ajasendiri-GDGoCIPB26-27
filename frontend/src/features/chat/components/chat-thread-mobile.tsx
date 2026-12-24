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
  type AgentRunStatus,
  type AskUserPayload,
  type ChatDraftSummary,
  type ChatMessageResource,
  type ChatTraceStep,
} from '../types/schema';
import { ChatAskUserCard } from './chat-ask-user-card';
import { ChatDraftCard } from './chat-draft-card';
import { ChatMessageItem } from './chat-message-item';
import { ChatErrorAlert, ChatLoadingSpinner } from './chat-states';
import { ChatTracePanel } from './chat-trace-panel';

export interface ChatThreadMobileProps {
  readonly workspaceId: string | null;
  readonly messages: readonly ChatMessageResource[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onRetryStream: () => void;
  readonly runStatus: AgentRunStatus | null;
  readonly traceSteps: readonly ChatTraceStep[];
  readonly latestDrafts: readonly ChatDraftSummary[];
  readonly activeAskUser: AskUserPayload | null;
  readonly isStreaming: boolean;
  readonly streamError: string | null;
  readonly onAnswerAskUser: (answer: string) => Promise<void>;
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

export function ChatThreadMobile({
  workspaceId,
  messages,
  loading,
  error,
  onRetry,
  onRetryStream,
  runStatus,
  traceSteps,
  latestDrafts,
  activeAskUser,
  isStreaming,
  streamError,
  onAnswerAskUser,
  onDraftDecision,
}: ChatThreadMobileProps) {
  if (loading && messages.length === 0) {
    return <ChatLoadingSpinner label="Memuat percakapan" />;
  }

  if (error !== null && messages.length === 0) {
    return (
      <div className="flex flex-1 items-center px-3 py-6">
        <ChatErrorAlert
          title="Percakapan gagal dimuat"
          message={error}
          onRetry={onRetry}
        />
      </div>
    );
  }

  const isRunning = isActiveRunStatus(runStatus);
  const lastAssistantIndex = findLastAssistantIndex(messages);
  const showTraceAtBottom =
    isRunning || (lastAssistantIndex === -1 && traceSteps.length > 0);
  const hasTraceForLatestAssistant =
    !isRunning && lastAssistantIndex !== -1 && traceSteps.length > 0;

  return (
    <MessageScrollerProvider>
      <MessageScroller className="min-h-0 flex-1">
        <MessageScrollerViewport className="px-3 py-4">
          <MessageScrollerContent className="gap-5 pb-6">
            {messages.map((message, index) => {
              const isLatestAssistant =
                hasTraceForLatestAssistant && index === lastAssistantIndex;

              return (
                <MessageScrollerItem
                  key={message.id}
                  scrollAnchor={message.role === 'user'}
                  className="flex flex-col gap-2.5"
                >
                  {isLatestAssistant ? (
                    <ChatTracePanel runStatus={runStatus} steps={traceSteps} />
                  ) : null}
                  <ChatMessageItem message={message} isMobile />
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
              <MessageScrollerItem className="flex flex-col gap-2.5">
                <ChatTracePanel runStatus={runStatus} steps={traceSteps} />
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

            {activeAskUser !== null ? (
              <MessageScrollerItem>
                <ChatAskUserCard
                  askUser={activeAskUser}
                  disabled={isStreaming}
                  onAnswer={onAnswerAskUser}
                />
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
          className="start-auto inset-s-auto end-4 min-h-11 min-w-11 translate-x-0 rounded-full shadow-md data-[direction=end]:bottom-4"
        />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}
