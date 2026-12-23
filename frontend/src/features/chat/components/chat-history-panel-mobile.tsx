import { SearchIcon, SquarePenIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { cn } from '@/lib/utils';
import type { ConversationResource } from '../types/schema';
import {
  getConversationDisplayTitle,
  groupConversationsByDate,
} from '../utils/chat-formatters';
import {
  ChatErrorAlert,
  ChatHistoryEmpty,
  ChatHistorySkeleton,
} from './chat-states';

export interface ChatHistoryPanelMobileProps {
  readonly conversations: readonly ConversationResource[];
  readonly activeConversationId: string | null;
  readonly searchQuery: string;
  readonly onSearchChange: (value: string) => void;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onSelectConversation: (conversationId: string) => void;
  readonly onNewConversation: () => void;
}

export function ChatHistoryPanelMobile({
  conversations,
  activeConversationId,
  searchQuery,
  onSearchChange,
  loading,
  error,
  onRetry,
  onSelectConversation,
  onNewConversation,
}: ChatHistoryPanelMobileProps) {
  const grouped = groupConversationsByDate(conversations);
  const isFiltered = searchQuery.trim() !== '';

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <div className="flex shrink-0 flex-col gap-2.5 border-b border-border p-3">
        <Button
          type="button"
          variant="outline"
          onClick={onNewConversation}
          className="min-h-11 w-full justify-center gap-2"
        >
          <SquarePenIcon className="size-4" />
          <span>Percakapan Baru</span>
        </Button>
        <InputGroup className="h-11 bg-background">
          <InputGroupAddon align="inline-start">
            <SearchIcon className="size-4 text-muted-foreground" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Cari percakapan..."
            aria-label="Cari percakapan"
            className="text-base"
          />
          {isFiltered ? (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-sm"
                onClick={() => onSearchChange('')}
                aria-label="Hapus pencarian"
                className="min-h-9 min-w-9"
              >
                <XIcon className="size-4" />
              </InputGroupButton>
            </InputGroupAddon>
          ) : null}
        </InputGroup>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 pb-safe">
        {loading && conversations.length === 0 ? (
          <ChatHistorySkeleton />
        ) : error !== null ? (
          <ChatErrorAlert
            title="Riwayat gagal dimuat"
            message={error}
            onRetry={onRetry}
          />
        ) : grouped.length === 0 ? (
          <ChatHistoryEmpty isFiltered={isFiltered} />
        ) : (
          grouped.map((group) => (
            <section key={group.label} className="flex flex-col gap-1">
              <h3 className="px-2 py-1 text-xs font-medium text-muted-foreground">
                {group.label}
              </h3>
              <ul className="flex flex-col gap-1">
                {group.items.map((conversation) => {
                  const isActive = conversation.id === activeConversationId;
                  return (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conversation.id)}
                        aria-current={isActive ? 'true' : undefined}
                        className={cn(
                          'flex min-h-11 w-full items-center gap-2 rounded-lg border-l-2 px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isActive
                            ? 'border-l-primary bg-accent font-medium text-accent-foreground'
                            : 'border-l-transparent text-foreground active:bg-muted/70',
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {getConversationDisplayTitle(conversation)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
