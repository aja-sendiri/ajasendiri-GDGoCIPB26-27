import { useSyncExternalStore } from 'react';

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

export interface UseChatShellLayoutResult {
  readonly isWideDesktop: boolean;
}

export function useChatShellLayout(): UseChatShellLayoutResult {
  const isWideDesktop = useSyncExternalStore(
    subscribeDesktopRail,
    getDesktopRailSnapshot,
    getDesktopRailServerSnapshot,
  );

  return {
    isWideDesktop,
  };
}
