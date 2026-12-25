import { useCallback, useEffect, useRef } from 'react';
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { UseChatResult } from '../hooks/useChat';
import { useChatComposerFeatures } from '../hooks/useChatComposerFeatures';
import { useChatFileDrop } from '../hooks/useChatFileDrop';
import { useChatShellLayout } from '../hooks/useChatShellLayout';
import { resolveFullChatTitle } from '../utils/chat-formatters';
import { ChatAskUserCard } from './chat-ask-user-card';
import { ChatComposer } from './chat-composer';
import { ChatFileDropOverlay } from './chat-file-drop-overlay';
import { ChatHistoryPanel } from './chat-history-panel';
import { ChatHistoryPanelMobile } from './chat-history-panel-mobile';
import { ChatSessionTitle } from './chat-session-title';
import { ChatErrorAlert } from './chat-states';
import { ChatThread } from './chat-thread';
import { ChatWelcome } from './chat-welcome';

export interface ChatShellProps {
  readonly chat: UseChatResult;
}

export function ChatShell({ chat }: ChatShellProps) {
  const { isWideDesktop } = useChatShellLayout();
  const { conversationsState, composer } = chat;
  const { triggers, autocomplete } = useChatComposerFeatures({
    activeWorkspaceId: chat.activeWorkspaceId,
    activeConversationId: chat.activeConversationId,
  });
  const { isDraggingFiles, dragHandlers } = useChatFileDrop({
    onFiles: composer.handleFiles,
    disabled: composer.isSubmitting || chat.isCancelling,
  });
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

  const activeConversationForRename = chat.activeConversation?.id ?? null;
  const handleRename = useCallback(
    async (nextTitle: string) => {
      if (activeConversationForRename === null) {
        return;
      }
      await chat.renameConversation(activeConversationForRename, nextTitle);
    },
    [activeConversationForRename, chat],
  );

  const showWelcome =
    chat.activeConversationId === null &&
    chat.messages.length === 0 &&
    !chat.detailLoading;

  const headerTitle =
    chat.activeConversation !== null
      ? resolveFullChatTitle(chat.activeConversation, chat.messages)
      : 'Percakapan Baru';

  const threadStageRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const stageNode = threadStageRef.current;
    const dockNode = dockRef.current;
    if (stageNode === null || dockNode === null || showWelcome) {
      return;
    }
    const updateDockHeight = () => {
      const nextHeight = Math.ceil(dockNode.getBoundingClientRect().height);
      if (nextHeight > 0) {
        stageNode.style.setProperty('--chat-dock-height', `${nextHeight}px`);
      }
    };
    updateDockHeight();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(updateDockHeight);
    observer.observe(dockNode);
    return () => {
      observer.disconnect();
    };
  }, [chat.activeAskUser, showWelcome]);

  const composerNode = (
    <ChatComposer
      value={composer.value}
      onValueChange={composer.setValue}
      attachments={composer.attachments}
      onAttachmentsChange={composer.setAttachments}
      onFiles={composer.handleFiles}
      triggers={triggers}
      autocomplete={autocomplete}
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
      {...dragHandlers}
      className={cn(
        'relative flex min-h-0 w-full min-w-0 flex-1 overflow-hidden bg-background p-2',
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

      <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs dark:border-border dark:shadow-sm">
        <ChatFileDropOverlay visible={isDraggingFiles} />
        <div
          aria-hidden="true"
          className={cn(
            'bg-artha-welcome-wash pointer-events-none absolute inset-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            showWelcome ? 'opacity-100' : 'opacity-0',
          )}
        />

        <div className="relative z-10 flex h-11 shrink-0 items-center gap-2 border-b border-border/60 bg-card/70 px-3 backdrop-blur-xs">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleToggleHistory}
            aria-expanded={isHistoryOpen}
            aria-label={isHistoryOpen ? 'Tutup riwayat percakapan' : 'Buka riwayat percakapan'}
            className="size-11 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-primary/10 hover:text-primary lg:size-8"
          >
            {isHistoryOpen ? (
              <PanelLeftCloseIcon className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftOpenIcon className="size-4" aria-hidden="true" />
            )}
          </Button>
          {chat.detailLoading ? (
            <Skeleton
              aria-label="Memuat judul percakapan"
              className="h-4 w-40 rounded-md motion-reduce:animate-none"
            />
          ) : (
            <ChatSessionTitle
              title={headerTitle}
              conversationId={activeConversationForRename}
              onRename={activeConversationForRename !== null ? handleRename : undefined}
            />
          )}
        </div>

        {chat.invalidConversationParam ? (
          <div className="relative z-10 mx-auto w-full max-w-3xl px-4 pt-3">
            <ChatErrorAlert
              title="Tautan percakapan tidak valid"
              message="Parameter percakapan pada URL tidak dikenali. Memulai dari layar awal."
            />
          </div>
        ) : null}

        <div
          ref={threadStageRef}
          className="@container relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div
            className={cn(
              'flex min-h-0 flex-1 flex-col transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
              showWelcome ? 'pointer-events-none opacity-0' : 'opacity-100',
            )}
          >
            {!showWelcome ? (
              <ChatThread
                workspaceId={chat.activeWorkspaceId}
                messages={chat.messages}
                loading={chat.detailLoading}
                error={chat.detailError}
                onRetry={chat.retryLoadConversation}
                onRetryStream={chat.retryStream}
                runStatus={chat.runStatus}
                runId={chat.activeRunId}
                wasQueued={!chat.hasRunStarted}
                traceSteps={chat.traceSteps}
                reasoningSteps={chat.reasoningSteps}
                latestDrafts={chat.latestDrafts}
                hasAskUser={chat.activeAskUser !== null}
                streamError={chat.streamError}
                onDraftDecision={chat.notifyDraftDecision}
              />
            ) : null}
          </div>

          <div
            ref={dockRef}
            className={cn(
              'pointer-events-none absolute inset-x-0 bottom-0 z-20 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
              !showWelcome && 'bg-gradient-to-t from-card from-70% via-card/95 to-transparent',
              showWelcome ? '-translate-y-[clamp(9.5rem,38dvh,25rem)]' : 'translate-y-0',
            )}
          >
            <div
              aria-hidden={!showWelcome}
              inert={!showWelcome}
              className={cn(
                'pointer-events-none absolute inset-x-0 bottom-full mb-3 flex justify-center transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                showWelcome ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0',
              )}
            >
              <ChatWelcome />
            </div>
            {!showWelcome && chat.activeAskUser !== null ? (
              <div className="pointer-events-none px-4 pb-1.5">
                <div className="pointer-events-auto mx-auto max-h-[45dvh] w-full max-w-3xl overflow-y-auto rounded-xl transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                  <ChatAskUserCard
                    askUser={chat.activeAskUser}
                    askUserKey={chat.activeAskUserKey}
                    disabled={chat.isStreaming}
                    onAnswer={chat.answerAskUser}
                    onDismiss={chat.dismissAskUser}
                    onSkip={chat.skipAskUser}
                  />
                </div>
              </div>
            ) : null}
            {composerNode}
          </div>
        </div>
      </div>

      {!isWideDesktop ? (
        <Sheet open={chat.isHistorySheetOpen} onOpenChange={chat.setHistorySheetOpen}>
          <SheetContent side="left" showCloseButton={false} className="w-80 gap-0 p-0">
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
