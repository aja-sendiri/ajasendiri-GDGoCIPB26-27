import { useCallback } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { UseChatResult } from '../hooks/useChat';
import { ChatComposerMobile } from './chat-composer-mobile';
import { ChatHeaderMobile } from './chat-header-mobile';
import { ChatHistoryPanelMobile } from './chat-history-panel-mobile';
import { ChatMessageUndoDialog } from './chat-message-undo-dialog';
import { ChatErrorAlert } from './chat-states';
import { ChatThreadMobile } from './chat-thread-mobile';
import { ChatWelcomeMobile } from './chat-welcome-mobile';

export interface ChatShellMobileProps {
  readonly chat: UseChatResult;
}

export function ChatShellMobile({ chat }: ChatShellMobileProps) {
  const { conversationsState, composer } = chat;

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
    <div className="bg-artha-welcome-wash flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
      <ChatHeaderMobile
        activeConversation={chat.activeConversation}
        messages={chat.messages}
        runStatus={chat.runStatus}
        isHistoryOpen={chat.isHistorySheetOpen}
        onOpenHistory={() => chat.setHistorySheetOpen(true)}
        onNewConversation={chat.startNewConversation}
      />

      {chat.invalidConversationParam ? (
        <div className="px-3 pt-2">
          <ChatErrorAlert
            title="Tautan tidak valid"
            message="Parameter percakapan pada URL tidak dikenali."
          />
        </div>
      ) : null}

      {showWelcome ? (
        <div className="flex min-h-0 flex-1 overflow-y-auto">
          <ChatWelcomeMobile />
        </div>
      ) : (
        <ChatThreadMobile
          messages={chat.messages}
          loading={chat.detailLoading}
          error={chat.detailError}
          onRetry={chat.retryLoadConversation}
          runStatus={chat.runStatus}
          traceSteps={chat.traceSteps}
          latestDrafts={chat.latestDrafts}
          streamError={chat.streamError}
          onUndoMessage={chat.requestUndo}
        />
      )}

      <ChatComposerMobile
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

      <Sheet open={chat.isHistorySheetOpen} onOpenChange={chat.setHistorySheetOpen}>
        <SheetContent side="left" className="w-[85vw] max-w-80 gap-0 p-0">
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
            onRenameConversation={chat.renameConversation}
            onCopyConversation={(id) => {
              void chat.copyConversation(id);
            }}
            onDeleteConversation={chat.deleteConversation}
          />
        </SheetContent>
      </Sheet>

      <ChatMessageUndoDialog
        target={chat.undoTarget}
        onClose={chat.cancelUndo}
        onConfirm={chat.confirmUndo}
      />
    </div>
  );
}
