import { useCallback } from 'react';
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
import { ChatAskUserCard } from './chat-ask-user-card';
import { ChatComposerMobile } from './chat-composer-mobile';
import { ChatFileDropOverlay } from './chat-file-drop-overlay';
import { ChatHeaderMobile } from './chat-header-mobile';
import { ChatHistoryPanelMobile } from './chat-history-panel-mobile';
import { ChatErrorAlert } from './chat-states';
import { ChatThreadMobile } from './chat-thread-mobile';
import { ChatWelcomeMobile } from './chat-welcome-mobile';

export interface ChatShellMobileProps {
  readonly chat: UseChatResult;
}

export function ChatShellMobile({ chat }: ChatShellMobileProps) {
  const { conversationsState, composer } = chat;
  const { triggers, autocomplete } = useChatComposerFeatures({
    activeWorkspaceId: chat.activeWorkspaceId,
    activeConversationId: chat.activeConversationId,
  });
  const { isDraggingFiles, dragHandlers } = useChatFileDrop({
    onFiles: composer.handleFiles,
    disabled: composer.isSubmitting || chat.isCancelling,
  });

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
    <div
      {...dragHandlers}
      className="relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-card"
    >
      <ChatFileDropOverlay visible={isDraggingFiles} />
      <div
        aria-hidden="true"
        className={cn(
          'bg-artha-welcome-wash pointer-events-none absolute inset-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
          showWelcome ? 'opacity-100' : 'opacity-0',
        )}
      />

      <div className="relative z-10 shrink-0">
        <ChatHeaderMobile
          activeConversation={chat.activeConversation}
          messages={chat.messages}
          runStatus={chat.runStatus}
          detailLoading={chat.detailLoading}
          isHistoryOpen={chat.isHistorySheetOpen}
          onOpenHistory={() => chat.setHistorySheetOpen(true)}
          onNewConversation={chat.startNewConversation}
          onRenameConversation={chat.renameConversation}
        />
      </div>

      {chat.invalidConversationParam ? (
        <div className="relative z-10 px-3 pt-2">
          <ChatErrorAlert
            title="Tautan tidak valid"
            message="Parameter percakapan pada URL tidak dikenali."
          />
        </div>
      ) : null}

      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          aria-hidden={!showWelcome}
          inert={!showWelcome}
          className={cn(
            'absolute inset-0 z-10 flex overflow-y-auto transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            showWelcome
              ? 'translate-y-0 opacity-100'
              : 'pointer-events-none -translate-y-2 opacity-0',
          )}
        >
          <ChatWelcomeMobile />
        </div>

        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            showWelcome ? 'pointer-events-none opacity-0' : 'opacity-100',
          )}
        >
          {!showWelcome ? (
            <ChatThreadMobile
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
      </div>

      <div className="relative z-10 shrink-0">
        {!showWelcome && chat.activeAskUser !== null ? (
          <div className="px-3 pt-1 pb-1">
            <div className="max-h-[55dvh] w-full overflow-y-auto rounded-xl transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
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
        <ChatComposerMobile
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
      </div>

      <Sheet open={chat.isHistorySheetOpen} onOpenChange={chat.setHistorySheetOpen}>
        <SheetContent side="left" showCloseButton={false} className="w-[85vw] max-w-80 gap-0 p-0">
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
    </div>
  );
}
