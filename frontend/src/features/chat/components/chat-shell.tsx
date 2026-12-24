import { useCallback } from 'react';
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { UseChatResult } from '../hooks/useChat';
import { useChatShellLayout } from '../hooks/useChatShellLayout';
import { resolveFullChatTitle } from '../utils/chat-formatters';
import { ChatComposer } from './chat-composer';
import { ChatHistoryPanel } from './chat-history-panel';
import { ChatHistoryPanelMobile } from './chat-history-panel-mobile';
import { ChatErrorAlert } from './chat-states';
import { ChatThread } from './chat-thread';
import { ChatWelcome } from './chat-welcome';

export interface ChatShellProps {
  readonly chat: UseChatResult;
}

export function ChatShell({ chat }: ChatShellProps) {
  const { isWideDesktop } = useChatShellLayout({
    activeConversation: chat.activeConversation,
    messages: chat.messages,
    isRailOpen: chat.isRailOpen,
  });
  const { conversationsState, composer } = chat;
  const isHistoryOpen = isWideDesktop ? chat.isRailOpen : chat.isHistorySheetOpen;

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

  const headerTitle =
    chat.activeConversation !== null
      ? resolveFullChatTitle(chat.activeConversation, chat.messages)
      : 'Percakapan Baru';

  const composerNode = (
    <ChatComposer
      value={composer.value}
      onValueChange={composer.setValue}
      attachments={composer.attachments}
      onAttachmentsChange={composer.setAttachments}
      onFiles={composer.handleFiles}
      duplicateWarning={composer.duplicateWarning}
      mode={chat.mode}
      onModeChange={chat.setMode}
      policiesState={chat.policiesState}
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

  return (
    <div
      className={cn(
        'flex min-h-0 w-full min-w-0 flex-1 overflow-hidden bg-background p-2',
        isWideDesktop && chat.isRailOpen ? 'gap-2' : 'gap-0',
      )}
    >
      {isWideDesktop ? (
        <aside
          aria-label="Daftar riwayat percakapan"
          aria-hidden={!chat.isRailOpen}
          inert={!chat.isRailOpen}
          data-state={chat.isRailOpen ? 'open' : 'collapsed'}
          className={cn(
            'h-full shrink-0 self-stretch overflow-hidden transition-[width,opacity] duration-200 ease-linear motion-reduce:transition-none',
            chat.isRailOpen
              ? 'w-64 opacity-100'
              : 'pointer-events-none w-0 opacity-0',
          )}
        >
          <div className="h-full w-64">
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

      <div className="bg-artha-welcome-wash relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border/70 shadow-xs dark:border-border dark:shadow-sm">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border/60 bg-card/70 px-3 backdrop-blur-xs">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleToggleHistory}
            aria-expanded={isHistoryOpen}
            aria-label={isHistoryOpen ? 'Tutup riwayat percakapan' : 'Buka riwayat percakapan'}
            className="size-8 shrink-0 cursor-pointer rounded-full text-muted-foreground hover:bg-primary/10 hover:text-primary"
          >
            {isHistoryOpen ? (
              <PanelLeftCloseIcon className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftOpenIcon className="size-4" aria-hidden="true" />
            )}
          </Button>
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
            {headerTitle}
          </span>
        </div>

        {chat.invalidConversationParam ? (
          <div className="mx-auto w-full max-w-3xl px-4 pt-3">
            <ChatErrorAlert
              title="Tautan percakapan tidak valid"
              message="Parameter percakapan pada URL tidak dikenali. Memulai dari layar awal."
            />
          </div>
        ) : null}

        {showWelcome ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 overflow-y-auto py-8">
            <ChatWelcome />
            <div className="w-full">{composerNode}</div>
          </div>
        ) : (
          <>
            <ChatThread
              workspaceId={chat.activeWorkspaceId}
              messages={chat.messages}
              loading={chat.detailLoading}
              error={chat.detailError}
              onRetry={chat.retryLoadConversation}
              onRetryStream={chat.retryStream}
              runStatus={chat.runStatus}
              traceSteps={chat.traceSteps}
              latestDrafts={chat.latestDrafts}
              activeAskUser={chat.activeAskUser}
              isStreaming={chat.isStreaming}
              streamError={chat.streamError}
              onAnswerAskUser={chat.answerAskUser}
              onDraftDecision={chat.notifyDraftDecision}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
              {composerNode}
            </div>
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
