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
    <div className="flex h-full min-h-0 flex-1 flex-col bg-background">
      <form
        onSubmit={handleSearchSubmit}
        className="flex shrink-0 flex-col px-2 pt-1 pb-2"
      >
        <InputGroup className="h-9 rounded-md border-border bg-card shadow-sm dark:bg-card">
          <InputGroupAddon align="inline-start">
            <SearchIcon className="size-4 text-muted-foreground" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={draftQuery}
            onChange={(event) => setDraftQuery(event.target.value)}
            placeholder="Cari percakapan..."
            aria-label="Cari percakapan"
            className="placeholder:text-[13px]"
          />
          {hasInputValue ? (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                onClick={handleClearSearch}
                aria-label="Hapus pencarian"
              >
                <XIcon className="size-3.5" />
              </InputGroupButton>
            </InputGroupAddon>
          ) : null}
        </InputGroup>
      </form>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2">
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
          grouped.map((group, index) => (
            <section key={group.label} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 px-0.5 py-1">
                <h3 className="text-xs font-medium text-muted-foreground">
                  {group.label}
                </h3>
                {index === 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onNewConversation}
                    aria-label="Percakapan baru"
                    title="Percakapan baru"
                    className="size-7 shrink-0 rounded-full text-muted-foreground hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/20 dark:hover:text-primary"
                  >
                    <SquarePenIcon aria-hidden="true" className="size-3.5" />
                  </Button>
                ) : null}
              </div>
              <ul className="flex flex-col gap-0.5 pl-2">
                {group.items.map((conversation) => {
                  const isActive = conversation.id === activeConversationId;
                  return (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conversation.id)}
                        aria-current={isActive ? 'true' : undefined}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-sm border px-2.5 py-1 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isActive
                            ? 'border-primary bg-primary font-medium text-primary-foreground'
                            : 'border-transparent text-foreground hover:bg-primary/10 hover:text-primary dark:hover:bg-primary/15 dark:hover:text-primary',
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
