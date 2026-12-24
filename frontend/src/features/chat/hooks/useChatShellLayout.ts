import { useEffect, useSyncExternalStore } from 'react';
import {
  useSetNavbarRailOpen,
  useSetNavbarTitle,
} from '@/layouts/navbar-slot-context';
import type { ChatMessageResource, ConversationResource } from '../types/schema';
import { resolveFullChatTitle } from '../utils/chat-formatters';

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

export interface UseChatShellLayoutOptions {
  readonly activeConversation: ConversationResource | null;
  readonly messages: readonly ChatMessageResource[];
  readonly isRailOpen: boolean;
}

export interface UseChatShellLayoutResult {
  readonly isWideDesktop: boolean;
}

export function useChatShellLayout({
  activeConversation,
  messages,
  isRailOpen,
}: UseChatShellLayoutOptions): UseChatShellLayoutResult {
  const isWideDesktop = useSyncExternalStore(
    subscribeDesktopRail,
    getDesktopRailSnapshot,
    getDesktopRailServerSnapshot,
  );
  const setNavbarTitle = useSetNavbarTitle();
  const setNavbarRailOpen = useSetNavbarRailOpen();
  const isDesktopRailVisible = isWideDesktop && isRailOpen;
  const activeChatTitle =
    activeConversation !== null
      ? resolveFullChatTitle(activeConversation, messages)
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

  return {
    isWideDesktop,
  };
}
