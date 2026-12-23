import { Fragment } from 'react';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller';
import { Marker, MarkerContent } from '@/components/ui/marker';
import {
  isActiveRunStatus,
  type AgentRunStatus,
  type ChatDraftSummary,
  type ChatMessageResource,
  type ChatTraceStep,
} from '../types/schema';
import {
  formatDayDividerLabel,
  getDayDividerKey,
} from '../utils/chat-formatters';
import { ChatDraftCard } from './chat-draft-card';
import { ChatMessageItem } from './chat-message-item';
import { ChatErrorAlert, ChatThreadSkeleton } from './chat-states';
import { ChatTracePanel } from './chat-trace-panel';

export interface ChatThreadProps {
  readonly messages: readonly ChatMessageResource[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly runStatus: AgentRunStatus | null;
  readonly traceSteps: readonly ChatTraceStep[];
  readonly latestDrafts: readonly ChatDraftSummary[];
  readonly streamError: string | null;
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
  messages,
  loading,
  error,
  onRetry,
  runStatus,
  traceSteps,
  latestDrafts,
  streamError,
}: ChatThreadProps) {
  if (loading && messages.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 overflow-y-auto">
        <ChatThreadSkeleton />
      </div>
    );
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
        <MessageScrollerViewport className="px-4 py-6">
          <MessageScrollerContent className="mx-auto w-full max-w-3xl gap-6 pb-8">
            {messages.map((message, index) => {
              const prev = index > 0 ? messages[index - 1] : undefined;
              const currentDayKey = getDayDividerKey(message.created_at);
              const showDateDivider =
                prev === undefined ||
                getDayDividerKey(prev.created_at) !== currentDayKey;
              const isLatestAssistant =
                hasTraceForLatestAssistant && index === lastAssistantIndex;

              return (
                <Fragment key={message.id}>
                  {showDateDivider ? (
                    <Marker variant="separator" className="my-1 text-xs">
                      <MarkerContent>
                        {formatDayDividerLabel(message.created_at)}
                      </MarkerContent>
                    </Marker>
                  ) : null}
                  <MessageScrollerItem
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
                          <ChatDraftCard key={draft.draftId} draft={draft} />
                        ))}
                      </div>
                    ) : null}
                  </MessageScrollerItem>
                </Fragment>
              );
            })}

            {showTraceAtBottom ? (
              <MessageScrollerItem className="flex flex-col gap-3">
                <ChatTracePanel runStatus={runStatus} steps={traceSteps} />
                {latestDrafts.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {latestDrafts.map((draft) => (
                      <ChatDraftCard key={draft.draftId} draft={draft} />
                    ))}
                  </div>
                ) : null}
              </MessageScrollerItem>
            ) : null}

            {streamError !== null ? (
              <MessageScrollerItem>
                <ChatErrorAlert
                  title="Koneksi pembaruan terganggu"
                  message={streamError}
                  onRetry={onRetry}
                />
              </MessageScrollerItem>
            ) : null}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton
          direction="end"
          aria-label="Lompat ke pesan terbaru"
          className="size-9 rounded-full shadow-md"
        />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}
