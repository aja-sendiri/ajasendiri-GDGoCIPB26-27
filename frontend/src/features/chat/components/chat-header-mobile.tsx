import { HistoryIcon, Loader2Icon, SquarePenIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  isActiveRunStatus,
  type AgentRunStatus,
  type ChatMessageResource,
  type ConversationResource,
} from '../types/schema';
import { resolveFullChatTitle } from '../utils/chat-formatters';

export interface ChatHeaderMobileProps {
  readonly activeConversation: ConversationResource | null;
  readonly messages: readonly ChatMessageResource[];
  readonly runStatus: AgentRunStatus | null;
  readonly isHistoryOpen: boolean;
  readonly onOpenHistory: () => void;
  readonly onNewConversation: () => void;
}

export function ChatHeaderMobile({
  activeConversation,
  messages,
  runStatus,
  isHistoryOpen,
  onOpenHistory,
  onNewConversation,
}: ChatHeaderMobileProps) {
  const title =
    activeConversation !== null
      ? resolveFullChatTitle(activeConversation, messages)
      : 'Percakapan Baru';
  const isRunning = isActiveRunStatus(runStatus);

  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-2">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onOpenHistory}
        aria-expanded={isHistoryOpen}
        aria-label="Riwayat percakapan"
        className="min-h-11 min-w-11 shrink-0 cursor-pointer rounded-full hover:bg-primary/15 hover:text-primary"
      >
        <HistoryIcon aria-hidden="true" className="size-5" />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col items-center">
        <h2 className="max-w-full truncate text-center text-sm font-semibold leading-snug text-foreground">
          {title}
        </h2>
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
        className="min-h-11 min-w-11 shrink-0 cursor-pointer rounded-full hover:bg-primary/15 hover:text-primary"
      >
        <SquarePenIcon aria-hidden="true" className="size-5" />
      </Button>
    </div>
  );
}
