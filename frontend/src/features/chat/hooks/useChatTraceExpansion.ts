import { useState } from 'react';

export interface UseChatTraceExpansionResult {
  readonly isOpen: boolean;
  readonly setUserExpanded: (open: boolean) => void;
}

export function useChatTraceExpansion(
  isRunning: boolean,
  isCancelled = false,
  runId: string | null = null,
): UseChatTraceExpansionResult {
  const defaultOpen = isRunning || isCancelled;
  const resetKey = `${runId ?? ''}:${defaultOpen ? '1' : '0'}`;
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const [prevKey, setPrevKey] = useState<string>(resetKey);

  if (prevKey !== resetKey) {
    setPrevKey(resetKey);
    setUserExpanded(null);
  }

  return {
    isOpen: userExpanded !== null ? userExpanded : defaultOpen,
    setUserExpanded,
  };
}
