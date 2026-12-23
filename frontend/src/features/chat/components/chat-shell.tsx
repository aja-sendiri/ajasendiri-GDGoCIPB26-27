import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { PanelLeftIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  useNavbarLeadingSlot,
  useSetNavbarRailOpen,
  useSetNavbarTitle,
} from '@/layouts/navbar-slot-context';
import { cn } from '@/lib/utils';
import type { UseChatResult } from '../hooks/useChat';
import { resolveFullChatTitle } from '../utils/chat-formatters';
import { ChatComposer } from './chat-composer';
import { ChatHistoryPanel } from './chat-history-panel';
import { ChatHistoryPanelMobile } from './chat-history-panel-mobile';
import { ChatErrorAlert } from './chat-states';
import { ChatThread } from './chat-thread';
import { ChatWelcome } from './chat-welcome';

const DESKTOP_RAIL_MEDIA_QUERY = '(min-width: 1024px)';

function subscribeDesktopRail(callback: () => void): () => void {
  const mediaQuery = window.matchMedia(DESKTOP_RAIL_MEDIA_QUERY);
  mediaQuery.addEventListener('change', callback);
  return () => {
    mediaQuery.removeEventListener('change', callback);
  };
}

function getDesktopRailSnapshot(): boolean {
  return window.innerWidth >= 1024;
}

function getDesktopRailServerSnapshot(): boolean {
  return true;
}

export interface ChatShellProps {
  readonly chat: UseChatResult;
}

export function ChatShell({ chat }: ChatShellProps) {
  const isWideDesktop = useSyncExternalStore(
    subscribeDesktopRail,
    getDesktopRailSnapshot,
    getDesktopRailServerSnapshot,
  );
  const navbarLeadingSlot = useNavbarLeadingSlot();
  const setNavbarTitle = useSetNavbarTitle();
  const setNavbarRailOpen = useSetNavbarRailOpen();
  const { conversationsState, composer } = chat;
  const isHistoryOpen = isWideDesktop ? chat.isRailOpen : chat.isHistorySheetOpen;
  const isDesktopRailVisible = isWideDesktop && chat.isRailOpen;
  const activeChatTitle =
    chat.activeConversation !== null
      ? resolveFullChatTitle(chat.activeConversation, chat.messages)
      : null;

  useEffect(() => {
    if (setNavbarTitle === null) {
      return;
    }
    setNavbarTitle(activeChatTitle);
    return () => {
      setNavbarTitle(null);
    };
  }, [activeChatTitle, setNavbarTitle]);

  useEffect(() => {
    if (setNavbarRailOpen === null) {
      return;
    }
    setNavbarRailOpen(isDesktopRailVisible);
    return () => {
      setNavbarRailOpen(false);
    };
  }, [isDesktopRailVisible, setNavbarRailOpen]);

  const handleToggleHistory = useCallback(() => {
    if (isWideDesktop) {
      chat.toggleRail();
      return;
    }
    chat.setHistorySheetOpen(!chat.isHistorySheetOpen);
  }, [chat, isWideDesktop]);

  const handleSubmitText = useCallback(
    (text: string) => {
      void composer.submitText(text);
    },
    [composer],
  );

  const handleStop = useCallback(() => {
    void chat.stopRun();
  }, [chat]);

  const showWelcome =
    chat.activeConversationId === null &&
    chat.messages.length === 0 &&
    !chat.detailLoading;

  const composerNode = (
    <ChatComposer
      value={composer.value}
      onValueChange={composer.setValue}
      attachments={composer.attachments}
      onAttachmentsChange={composer.setAttachments}
      onFiles={composer.handleFiles}
      charCount={composer.charCount}
      isOverLimit={composer.isOverLimit}
      isSubmitting={composer.isSubmitting}
      isStreaming={chat.isStreaming}
      isCancelling={chat.isCancelling}
      submitError={composer.submitError}
      onSubmitText={handleSubmitText}
      onStop={handleStop}
    />
  );

  const navbarControls = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={handleToggleHistory}
      aria-expanded={isHistoryOpen}
      aria-label="Riwayat percakapan"
      className="size-10 shrink-0 rounded-full hover:bg-primary/15 hover:text-primary aria-expanded:bg-transparent aria-expanded:text-foreground aria-expanded:hover:bg-primary/15 aria-expanded:hover:text-primary sm:size-8 dark:hover:bg-primary/20 dark:hover:text-primary dark:aria-expanded:hover:bg-primary/20 dark:aria-expanded:hover:text-primary"
    >
      {isHistoryOpen ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 3h4v18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" fill="currentColor" stroke="none" />
          <rect width="18" height="18" x="3" y="3" rx="2" />
          <path d="M9 3v18" />
        </svg>
      ) : (
        <PanelLeftIcon aria-hidden="true" />
      )}
    </Button>
  );

  return (
    <div
      className={cn(
        'flex min-h-0 w-full min-w-0 flex-1 overflow-hidden bg-background px-3 pt-1 pb-3',
        isWideDesktop && chat.isRailOpen ? 'gap-3' : 'gap-0',
      )}
    >
      {navbarLeadingSlot !== null ? createPortal(navbarControls, navbarLeadingSlot) : null}

      {isWideDesktop ? (
        <aside
          aria-label="Daftar riwayat percakapan"
          aria-hidden={!chat.isRailOpen}
          inert={!chat.isRailOpen}
          data-state={chat.isRailOpen ? 'open' : 'collapsed'}
          className={cn(
            'h-full shrink-0 self-stretch overflow-hidden bg-background transition-[width,opacity] duration-200 ease-linear motion-reduce:transition-none',
            chat.isRailOpen
              ? 'w-66 opacity-100'
              : 'pointer-events-none w-0 opacity-0',
          )}
        >
          <div
            className={cn(
              'h-full w-66 transition-transform duration-200 ease-linear motion-reduce:transition-none',
              chat.isRailOpen ? 'translate-x-0' : '-translate-x-4',
            )}
          >
            <ChatHistoryPanel
              conversations={conversationsState.filteredConversations}
              activeConversationId={chat.activeConversationId}
              searchQuery={conversationsState.searchQuery}
              onSearchChange={conversationsState.setSearchQuery}
              loading={conversationsState.loading}
              error={conversationsState.error}
              onRetry={() => {
                void conversationsState.refresh();
              }}
              onSelectConversation={chat.selectConversation}
              onNewConversation={chat.startNewConversation}
            />
          </div>
        </aside>
      ) : null}

      <div className="bg-artha-welcome-wash flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border/70 shadow-xs dark:border-border dark:shadow-sm">
        {chat.invalidConversationParam ? (
          <div className="mx-auto w-full max-w-3xl px-4 pt-3">
            <ChatErrorAlert
              title="Tautan percakapan tidak valid"
              message="Parameter percakapan pada URL tidak dikenali. Memulai dari layar awal."
            />
          </div>
        ) : null}

        {showWelcome ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 overflow-y-auto py-8">
            <ChatWelcome />
            <div className="w-full">{composerNode}</div>
          </div>
        ) : (
          <>
            <ChatThread
              messages={chat.messages}
              loading={chat.detailLoading}
              error={chat.detailError}
              onRetry={chat.retryLoadConversation}
              runStatus={chat.runStatus}
              traceSteps={chat.traceSteps}
              latestDrafts={chat.latestDrafts}
              streamError={chat.streamError}
            />
            {composerNode}
          </>
        )}
      </div>

      {!isWideDesktop ? (
        <Sheet open={chat.isHistorySheetOpen} onOpenChange={chat.setHistorySheetOpen}>
          <SheetContent side="left" className="w-80 gap-0 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Riwayat percakapan</SheetTitle>
              <SheetDescription>
                Pilih percakapan sebelumnya atau mulai percakapan baru.
              </SheetDescription>
            </SheetHeader>
            <ChatHistoryPanelMobile
              conversations={conversationsState.filteredConversations}
              activeConversationId={chat.activeConversationId}
              searchQuery={conversationsState.searchQuery}
              onSearchChange={conversationsState.setSearchQuery}
              loading={conversationsState.loading}
              error={conversationsState.error}
              onRetry={() => {
                void conversationsState.refresh();
              }}
              onSelectConversation={chat.selectConversation}
              onNewConversation={chat.startNewConversation}
            />
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}
