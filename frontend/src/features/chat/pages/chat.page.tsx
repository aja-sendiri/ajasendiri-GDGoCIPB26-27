import { useCallback, useMemo } from 'react';
import { useAuth } from '@/context/auth-context';
import { useWorkspace } from '@/features/workspaces';
import { useIsMobile } from '@/hooks/use-mobile';
import { useSetHeaderBreadcrumb } from '@/layouts/header-breadcrumb-context';
import { ChatShell } from '../components/chat-shell';
import { ChatShellMobile } from '../components/chat-shell-mobile';
import { useChat } from '../hooks/useChat';
import { resolveFullChatTitle } from '../utils/chat-formatters';

export interface ChatPageProps {
  readonly onDraftCreated?: () => void;
}

export function ChatPage({ onDraftCreated }: ChatPageProps) {
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const { activeWorkspaceId } = useWorkspace();
  const chat = useChat({
    userId: user?.id ?? null,
    activeWorkspaceId,
    onDraftCreated,
  });

  const activeConversationId = chat.activeConversation?.id ?? null;
  const handleRename = useCallback(
    async (nextTitle: string) => {
      if (activeConversationId === null) {
        return;
      }
      await chat.renameConversation(activeConversationId, nextTitle);
    },
    [activeConversationId, chat],
  );

  const breadcrumbDetail = useMemo(
    () =>
      chat.activeConversation !== null
        ? {
            parentTo: '/chat',
            label: resolveFullChatTitle(chat.activeConversation, chat.messages),
            onRename: handleRename,
          }
        : null,
    [chat.activeConversation, chat.messages, handleRename],
  );
  useSetHeaderBreadcrumb(breadcrumbDetail);

  if (isMobile) {
    return <ChatShellMobile chat={chat} />;
  }

  return <ChatShell chat={chat} />;
}
