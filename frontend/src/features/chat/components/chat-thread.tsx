import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller';
import { useChatTurnNavigation } from '../hooks/useChatTurnNavigation';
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
import { ChatTurnNavigator } from './chat-turn-navigator';

export interface ChatThreadProps {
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

export function ChatThread({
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
}: ChatThreadProps) {
  const {
    viewportRef,
    turns,
    activeTurnId,
    hoveredTurnId,
    setHoveredTurnId,
    handleSelectTurn,
  } = useChatTurnNavigation(messages);

  if (loading && messages.length === 0) {
    return <ChatLoadingSpinner label="Memuat percakapan" />;
  }

  if (error !== null && messages.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-8">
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
        <ChatTurnNavigator
          turns={turns}
          activeTurnId={activeTurnId}
          hoveredTurnId={hoveredTurnId}
          onHoverTurn={setHoveredTurnId}
          onSelectTurn={handleSelectTurn}
        />
        <MessageScrollerViewport ref={viewportRef} className="px-4 py-6 md:pl-11">
          <MessageScrollerContent className="mx-auto w-full max-w-3xl gap-6 pb-[32dvh]">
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
                    <ChatTracePanel runStatus={runStatus} steps={traceSteps} />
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
          className="size-9 rounded-full shadow-md data-[direction=end]:bottom-28"
        />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}
