import { HistoryIcon, Loader2Icon, SquarePenIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  isActiveRunStatus,
  type AgentRunStatus,
  type ConversationResource,
} from '../types/schema';
import { getConversationDisplayTitle } from '../utils/chat-formatters';

export interface ChatHeaderMobileProps {
  readonly activeConversation: ConversationResource | null;
  readonly runStatus: AgentRunStatus | null;
  readonly isHistoryOpen: boolean;
  readonly onOpenHistory: () => void;
  readonly onNewConversation: () => void;
}

export function ChatHeaderMobile({
  activeConversation,
  runStatus,
  isHistoryOpen,
  onOpenHistory,
  onNewConversation,
}: ChatHeaderMobileProps) {
  const title =
    activeConversation !== null
      ? getConversationDisplayTitle(activeConversation)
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
        className="min-h-11 min-w-11 shrink-0"
      >
        <HistoryIcon className="size-5" />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col items-center">
        <h2 className="max-w-full truncate text-sm font-semibold text-foreground">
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
