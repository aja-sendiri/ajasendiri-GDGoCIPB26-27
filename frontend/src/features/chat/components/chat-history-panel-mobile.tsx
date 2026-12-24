import { SearchIcon, SquarePenIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SheetClose } from '@/components/ui/sheet';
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
    <div className="flex h-full min-h-0 flex-col bg-card">
      <div className="flex shrink-0 flex-col gap-2.5 border-b border-border p-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onNewConversation}
            className="min-h-11 flex-1 cursor-pointer justify-center gap-2"
          >
            <SquarePenIcon className="size-4" aria-hidden="true" />
            <span>Percakapan Baru</span>
          </Button>
          <SheetClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Tutup riwayat percakapan"
              className="size-11 shrink-0 cursor-pointer"
            >
              <XIcon className="size-4" aria-hidden="true" />
            </Button>
          </SheetClose>
        </div>
        <form onSubmit={handleSearchSubmit}>
          <InputGroup className="h-11 rounded-md border-border bg-background shadow-xs">
            <InputGroupAddon align="inline-start">
              <SearchIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={draftQuery}
              onChange={(event) => setDraftQuery(event.target.value)}
              placeholder="Cari riwayat termuat..."
              aria-label="Cari percakapan termuat"
              className="text-base placeholder:text-[13px]"
            />
            {hasInputValue ? (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-sm"
                  onClick={handleClearSearch}
                  aria-label="Hapus pencarian"
                  className="min-h-11 min-w-11"
                >
                  <XIcon className="size-4" aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
            ) : null}
          </InputGroup>
        </form>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 pb-safe">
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
              <h3 className="px-1 py-1 text-xs font-medium text-muted-foreground">
                {group.label}
              </h3>
              <ul className="flex flex-col gap-1">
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
                          'h-auto min-h-11 w-full cursor-pointer justify-start rounded-sm px-3 py-2 text-left text-sm font-normal transition-colors',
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
