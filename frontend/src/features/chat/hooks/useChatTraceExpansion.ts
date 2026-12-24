import { useState } from 'react';

export interface UseChatTraceExpansionResult {
  readonly isOpen: boolean;
  readonly setUserExpanded: (open: boolean) => void;
}

export function useChatTraceExpansion(
  isRunning: boolean,
): UseChatTraceExpansionResult {
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const [prevRunning, setPrevRunning] = useState<boolean>(isRunning);

  if (prevRunning !== isRunning) {
    setPrevRunning(isRunning);
    setUserExpanded(null);
  }

  return {
    isOpen: userExpanded !== null ? userExpanded : isRunning,
    setUserExpanded,
  };
}
