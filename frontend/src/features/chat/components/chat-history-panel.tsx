import { SearchIcon, SquarePenIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { cn } from '@/lib/utils';
import { useChatHistorySearch } from '../hooks/useChatHistorySearch';
import type { ConversationResource } from '../types/schema';
import {
  getConversationDisplayTitle,
  groupConversationsByDate,
} from '../utils/chat-formatters';
import {
  ChatErrorAlert,
  ChatHistoryEmpty,
  ChatLoadingSpinner,
} from './chat-states';

export interface ChatHistoryPanelProps {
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

export function ChatHistoryPanel({
  conversations,
  activeConversationId,
  searchQuery,
  onSearchChange,
  loading,
  error,
  onRetry,
  onSelectConversation,
  onNewConversation,
}: ChatHistoryPanelProps) {
  const {
    draftQuery,
    setDraftQuery,
    hasInputValue,
    handleSearchSubmit,
    handleClearSearch,
  } = useChatHistorySearch({
    searchQuery,
    onSearchChange,
  });
  const grouped = groupConversationsByDate(conversations);
  const isFiltered = searchQuery.trim() !== '';

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-card rounded-xl border border-border/70">
      <div className="flex shrink-0 flex-col gap-2 border-b border-border/60 p-2.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onNewConversation}
          className="h-9 w-full cursor-pointer justify-center gap-1.5"
        >
          <SquarePenIcon aria-hidden="true" className="size-3.5" />
          Percakapan baru
        </Button>
        <form onSubmit={handleSearchSubmit}>
          <InputGroup className="h-9 rounded-md border-border bg-background shadow-xs">
            <InputGroupAddon align="inline-start">
              <SearchIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={draftQuery}
              onChange={(event) => setDraftQuery(event.target.value)}
              placeholder="Cari riwayat termuat..."
              aria-label="Cari percakapan termuat"
              className="placeholder:text-[13px]"
            />
            {hasInputValue ? (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-xs"
                  onClick={handleClearSearch}
                  aria-label="Hapus pencarian"
                >
                  <XIcon className="size-3.5" aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
            ) : null}
          </InputGroup>
        </form>
      </div>

      <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2">
        {loading && conversations.length === 0 ? (
          <ChatLoadingSpinner label="Memuat riwayat" />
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
              <h3 className="px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                {group.label}
              </h3>
              <ul className="flex flex-col gap-0.5">
                {group.items.map((conversation) => {
                  const isActive = conversation.id === activeConversationId;
                  return (
                    <li key={conversation.id}>
                      <Button
                        type="button"
                        variant={isActive ? 'default' : 'ghost'}
                        onClick={() => onSelectConversation(conversation.id)}
                        aria-current={isActive ? 'true' : undefined}
                        className={cn(
                          'h-auto min-h-8 w-full cursor-pointer justify-start rounded-sm px-2.5 py-1.5 text-left text-[13px] font-normal transition-colors',
                          isActive
                            ? 'bg-primary font-medium text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground dark:hover:bg-primary/90 dark:hover:text-primary-foreground'
                            : 'text-foreground hover:bg-primary/10 hover:text-primary dark:hover:bg-primary/15 dark:hover:text-primary',
                        )}
                      >
                        <span className="truncate">
                          {getConversationDisplayTitle(conversation)}
                        </span>
                      </Button>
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
