import { Loader2Icon, PanelLeftIcon, SquarePenIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  isActiveRunStatus,
  type AgentRunStatus,
  type ConversationResource,
} from '../types/schema';
import { getConversationDisplayTitle } from '../utils/chat-formatters';

export interface ChatHeaderProps {
  readonly activeConversation: ConversationResource | null;
  readonly runStatus: AgentRunStatus | null;
  readonly isHistoryOpen: boolean;
  readonly onToggleHistory: () => void;
  readonly onNewConversation: () => void;
}

export function ChatHeader({
  activeConversation,
  runStatus,
  isHistoryOpen,
  onToggleHistory,
  onNewConversation,
}: ChatHeaderProps) {
  const title =
    activeConversation !== null
      ? getConversationDisplayTitle(activeConversation)
      : 'Percakapan Baru';
  const isRunning = isActiveRunStatus(runStatus);

  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4">
      <div className="flex min-w-0 items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggleHistory}
          aria-expanded={isHistoryOpen}
          aria-label="Riwayat percakapan"
          className="size-9 shrink-0"
        >
          <PanelLeftIcon className="size-4" />
        </Button>
        <h2 className="truncate text-sm font-semibold text-foreground">{title}</h2>
        {isRunning ? (
          <span
            aria-live="polite"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground"
          >
            <Loader2Icon className="size-3 animate-spin motion-reduce:animate-none" />
            Memproses
          </span>
        ) : null}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onNewConversation}
        className="h-9 shrink-0 gap-1.5 px-3"
      >
        <SquarePenIcon className="size-3.5" />
        <span>Percakapan Baru</span>
      </Button>
    </div>
  );
}
