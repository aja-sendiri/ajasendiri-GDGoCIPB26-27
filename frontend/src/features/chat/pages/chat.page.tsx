import { useWorkspace } from '@/features/workspaces';
import { useIsMobile } from '@/hooks/use-mobile';
import { ChatShell } from '../components/chat-shell';
import { ChatShellMobile } from '../components/chat-shell-mobile';
import { useChat } from '../hooks/useChat';

export interface ChatPageProps {
  readonly onDraftCreated?: () => void;
}

export function ChatPage({ onDraftCreated }: ChatPageProps) {
  const isMobile = useIsMobile();
  const { activeWorkspaceId } = useWorkspace();
  const chat = useChat({
    activeWorkspaceId,
    onDraftCreated,
  });

  if (isMobile) {
    return <ChatShellMobile chat={chat} />;
  }

  return <ChatShell chat={chat} />;
}
