import { useCallback, useSyncExternalStore } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { UseChatResult } from '../hooks/useChat';
import { ChatComposer } from './chat-composer';
import { ChatHeader } from './chat-header';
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
  const { conversationsState, composer } = chat;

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

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 overflow-hidden bg-background">
      {isWideDesktop && chat.isRailOpen ? (
        <aside
          aria-label="Daftar riwayat percakapan"
          className="h-full w-66 shrink-0 border-r border-border bg-card"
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
          />
        </aside>
      ) : null}

      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
        <ChatHeader
          activeConversation={chat.activeConversation}
          runStatus={chat.runStatus}
          isHistoryOpen={isWideDesktop ? chat.isRailOpen : chat.isHistorySheetOpen}
          onToggleHistory={handleToggleHistory}
          onNewConversation={chat.startNewConversation}
        />

        {chat.invalidConversationParam ? (
          <div className="mx-auto w-full max-w-3xl px-4 pt-3">
            <ChatErrorAlert
              title="Tautan percakapan tidak valid"
              message="Parameter percakapan pada URL tidak dikenali. Memulai dari layar awal."
            />
          </div>
        ) : null}

        {showWelcome ? (
          <div className="flex min-h-0 flex-1 overflow-y-auto">
            <ChatWelcome
              onSelectSuggestion={handleSubmitText}
              disabled={composer.isSubmitting || chat.isStreaming}
            />
          </div>
        ) : (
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
        )}

        <ChatComposer
          value={composer.value}
          onValueChange={composer.setValue}
          charCount={composer.charCount}
          isOverLimit={composer.isOverLimit}
          isSubmitting={composer.isSubmitting}
          isStreaming={chat.isStreaming}
          isCancelling={chat.isCancelling}
          submitError={composer.submitError}
          onSubmitText={handleSubmitText}
          onStop={handleStop}
        />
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
