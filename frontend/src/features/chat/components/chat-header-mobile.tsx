import { useCallback } from 'react';
import { HistoryIcon, Loader2Icon, SquarePenIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  isActiveRunStatus,
  type AgentRunStatus,
  type ChatMessageResource,
  type ConversationResource,
} from '../types/schema';
import { resolveFullChatTitle } from '../utils/chat-formatters';
import { ChatSessionTitle } from './chat-session-title';

export interface ChatHeaderMobileProps {
  readonly activeConversation: ConversationResource | null;
  readonly messages: readonly ChatMessageResource[];
  readonly runStatus: AgentRunStatus | null;
  readonly detailLoading?: boolean;
  readonly isHistoryOpen: boolean;
  readonly onOpenHistory: () => void;
  readonly onNewConversation: () => void;
  readonly onRenameConversation?: (conversationId: string, title: string) => Promise<void>;
}

export function ChatHeaderMobile({
  activeConversation,
  messages,
  runStatus,
  detailLoading = false,
  isHistoryOpen,
  onOpenHistory,
  onNewConversation,
  onRenameConversation,
}: ChatHeaderMobileProps) {
  const title =
    activeConversation !== null
      ? resolveFullChatTitle(activeConversation, messages)
      : 'Percakapan Baru';
  const isRunning = isActiveRunStatus(runStatus);
  const activeId = activeConversation?.id ?? null;

  const handleRename = useCallback(
    async (nextTitle: string) => {
      if (activeId === null || onRenameConversation === undefined) {
        return;
      }
      await onRenameConversation(activeId, nextTitle);
    },
    [activeId, onRenameConversation],
  );

  return (
    <div className="relative flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-2">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onOpenHistory}
        aria-expanded={isHistoryOpen}
        aria-label="Riwayat percakapan"
        className="min-h-11 min-w-11 shrink-0 cursor-pointer rounded-lg hover:bg-primary/15 hover:text-primary"
      >
        <HistoryIcon aria-hidden="true" className="size-5" />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col items-center">
        {detailLoading ? (
          <Skeleton
            aria-label="Memuat judul percakapan"
            className="h-4 w-36 rounded-md motion-reduce:animate-none"
          />
        ) : (
          <ChatSessionTitle
            title={title}
            conversationId={activeId}
            onRename={
              activeId !== null && onRenameConversation !== undefined
                ? handleRename
                : undefined
            }
            compact
          />
        )}
        {isRunning ? (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary"
          >
            <Loader2Icon className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Memproses
          </span>
        ) : null}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onNewConversation}
        aria-label="Percakapan baru"
        className="min-h-11 min-w-11 shrink-0 cursor-pointer rounded-lg hover:bg-primary/15 hover:text-primary"
      >
        <SquarePenIcon aria-hidden="true" className="size-5" />
      </Button>
    </div>
  );
}
