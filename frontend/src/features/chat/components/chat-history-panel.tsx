import {
  CopyIcon,
  PencilIcon,
  SearchIcon,
  SquarePenIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { cn } from '@/lib/utils';
import { useChatHistorySearch } from '../hooks/useChatHistorySearch';
import { useConversationItemActions } from '../hooks/useConversationItemActions';
import type { ConversationResource } from '../types/schema';
import { CHAT_AUTO_TITLE_MAX_LENGTH } from '../utils/chat-commands';
import {
  getConversationDisplayTitle,
  groupConversationsByDate,
} from '../utils/chat-formatters';
import { ChatConversationDeleteDialog } from './chat-conversation-delete-dialog';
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
  readonly onRenameConversation: (conversationId: string, title: string) => void;
  readonly onCopyConversation: (conversationId: string) => void;
  readonly onDeleteConversation: (conversationId: string) => void;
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
  onRenameConversation,
  onCopyConversation,
  onDeleteConversation,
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
  const actions = useConversationItemActions({
    onRenameConversation,
    onDeleteConversation,
  });
  const grouped = groupConversationsByDate(conversations);
  const isFiltered = searchQuery.trim() !== '';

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
                  const isEditing = actions.editingId === conversation.id;
                  const actionBtnClass = isActive
                    ? 'size-5 shrink-0 cursor-pointer rounded-full text-primary-foreground/85 hover:bg-primary-foreground/20 hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-primary-foreground dark:hover:bg-primary-foreground/20'
                    : 'size-5 shrink-0 cursor-pointer rounded-full text-muted-foreground hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring dark:hover:bg-primary';

                  return (
                    <li
                      key={conversation.id}
                      className={cn(
                        'group/item flex items-center gap-1 rounded-sm border transition-colors',
                        isActive
                          ? 'border-primary bg-primary font-medium text-primary-foreground'
                          : 'border-transparent text-foreground hover:bg-primary/10 hover:text-primary dark:hover:bg-primary/15 dark:hover:text-primary',
                      )}
                    >
                      {isEditing ? (
                        <Input
                          autoFocus
                          value={actions.draftTitle}
                          maxLength={CHAT_AUTO_TITLE_MAX_LENGTH}
                          aria-label="Ubah judul percakapan"
                          onFocus={(event) => event.currentTarget.select()}
                          onChange={(event) => actions.setDraftTitle(event.target.value)}
                          onBlur={actions.commitRename}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              actions.commitRename();
                            } else if (event.key === 'Escape') {
                              event.preventDefault();
                              actions.cancelRename();
                            }
                          }}
                          className={cn(
                            'h-auto rounded-sm border-0 bg-transparent px-2.5 py-1 text-[13px] leading-normal shadow-none focus-visible:border-0 focus-visible:ring-0 md:text-[13px] dark:bg-transparent',
                            isActive
                              ? 'font-medium text-primary-foreground selection:bg-primary-foreground/30 selection:text-primary-foreground'
                              : 'text-foreground selection:bg-primary/25',
                          )}
                        />
                      ) : (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => onSelectConversation(conversation.id)}
                            aria-current={isActive ? 'true' : undefined}
                            className="h-auto min-w-0 flex-1 cursor-pointer justify-start rounded-none border-0 px-2.5 py-1 text-left text-[13px] font-normal hover:bg-transparent hover:text-current dark:hover:bg-transparent"
                          >
                            <span className="truncate">
                              {getConversationDisplayTitle(conversation)}
                            </span>
                          </Button>
                          <div className="hidden shrink-0 items-center gap-0.5 pr-1 group-hover/item:flex group-focus-within/item:flex">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => actions.startRename(conversation)}
                              aria-label="Ganti nama percakapan"
                              title="Ganti nama"
                              className={actionBtnClass}
                            >
                              <PencilIcon aria-hidden="true" className="size-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => onCopyConversation(conversation.id)}
                              aria-label="Salin percakapan"
                              title="Salin"
                              className={actionBtnClass}
                            >
                              <CopyIcon aria-hidden="true" className="size-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => actions.setDeleteTarget(conversation)}
                              aria-label="Hapus percakapan"
                              title="Hapus"
                              className={actionBtnClass}
                            >
                              <Trash2Icon aria-hidden="true" className="size-3" />
                            </Button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>

      <ChatConversationDeleteDialog
        target={actions.deleteTarget}
        onClose={() => actions.setDeleteTarget(null)}
        onConfirm={actions.confirmDelete}
      />
    </div>
  );
}
