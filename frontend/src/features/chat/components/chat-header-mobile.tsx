import { createPortal } from 'react-dom';
import { HistoryIcon, Loader2Icon, SquarePenIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavbarLeadingSlot } from '@/layouts/navbar-slot-context';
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
  const navbarLeadingSlot = useNavbarLeadingSlot();

  const historyButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onOpenHistory}
      aria-expanded={isHistoryOpen}
      aria-label="Riwayat percakapan"
      className="size-10 shrink-0 rounded-full hover:bg-primary/15 hover:text-primary aria-expanded:bg-transparent aria-expanded:text-foreground aria-expanded:hover:bg-primary/15 aria-expanded:hover:text-primary sm:size-8 dark:hover:bg-primary/20 dark:hover:text-primary dark:aria-expanded:hover:bg-primary/20 dark:aria-expanded:hover:text-primary"
    >
      <HistoryIcon aria-hidden="true" />
    </Button>
  );

  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-2">
      {navbarLeadingSlot !== null ? createPortal(historyButton, navbarLeadingSlot) : historyButton}
      <div className="flex min-w-0 flex-1 flex-col items-center">
        <h2 className="max-w-full break-words text-center text-sm font-semibold leading-snug text-foreground">
          {title}
        </h2>
        {isRunning ? (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary"
          >
            <Loader2Icon className="size-3 animate-spin motion-reduce:animate-none" />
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
        className="min-h-11 min-w-11 shrink-0"
      >
        <SquarePenIcon className="size-5" />
      </Button>
    </div>
  );
}
