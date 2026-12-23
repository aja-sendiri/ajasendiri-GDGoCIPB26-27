import { useState, type FormEvent } from 'react';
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
  const [draftQuery, setDraftQuery] = useState(searchQuery);
  const grouped = groupConversationsByDate(conversations);
  const isFiltered = searchQuery.trim() !== '';
  const hasInputValue = draftQuery !== '' || searchQuery !== '';

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    onSearchChange(draftQuery);
  }

  function handleClearSearch(): void {
    setDraftQuery('');
    onSearchChange('');
  }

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
        <form onSubmit={handleSearchSubmit}>
          <InputGroup className="h-11 rounded-md border-border bg-background shadow-xs">
            <InputGroupAddon align="inline-start">
              <SearchIcon className="size-4 text-muted-foreground" />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={draftQuery}
              onChange={(event) => setDraftQuery(event.target.value)}
              placeholder="Cari percakapan..."
              aria-label="Cari percakapan"
              className="text-base placeholder:text-[13px]"
            />
            {hasInputValue ? (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-sm"
                  onClick={handleClearSearch}
                  aria-label="Hapus pencarian"
                  className="min-h-9 min-w-9"
                >
                  <XIcon className="size-4" />
                </InputGroupButton>
              </InputGroupAddon>
            ) : null}
          </InputGroup>
        </form>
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
              <h3 className="px-0.5 py-1 text-xs font-medium text-muted-foreground">
                {group.label}
              </h3>
              <ul className="flex flex-col gap-1 pl-2">
                {group.items.map((conversation) => {
                  const isActive = conversation.id === activeConversationId;
                  return (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conversation.id)}
                        aria-current={isActive ? 'true' : undefined}
                        className={cn(
                          'flex min-h-11 w-full items-center gap-2 rounded-sm border px-3 py-1.5 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isActive
                            ? 'border-primary bg-primary font-medium text-primary-foreground'
                            : 'border-transparent text-foreground hover:bg-primary/10 hover:text-primary active:bg-primary/15 dark:hover:bg-primary/15 dark:hover:text-primary',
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
