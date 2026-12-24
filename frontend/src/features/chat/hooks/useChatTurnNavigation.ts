import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { ChatMessageResource } from '../types/schema';
import {
  buildConversationTurns,
  resolveActiveTurnId,
  type ChatTurnItem,
  type TurnViewportPosition,
} from '../utils/chat-formatters';

export interface UseChatTurnNavigationResult {
  readonly viewportRef: RefObject<HTMLDivElement | null>;
  readonly turns: readonly ChatTurnItem[];
  readonly activeTurnId: string | null;
  readonly hoveredTurnId: string | null;
  readonly setHoveredTurnId: (turnId: string | null) => void;
  readonly handleSelectTurn: (turnId: string) => void;
}

export function useChatTurnNavigation(
  messages: readonly ChatMessageResource[],
): UseChatTurnNavigationResult {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [hoveredTurnId, setHoveredTurnId] = useState<string | null>(null);
  const turns = useMemo(() => buildConversationTurns(messages), [messages]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport === null || turns.length === 0) {
      return;
    }

    const updateActiveTurn = () => {
      const turnElements = viewport.querySelectorAll<HTMLElement>('[data-turn-id]');
      const viewportTop = viewport.getBoundingClientRect().top;
      const positions: TurnViewportPosition[] = [];

      for (const element of turnElements) {
        const turnId = element.dataset.turnId;
        if (turnId === undefined) {
          continue;
        }
        positions.push({
          turnId,
          offsetTop: element.getBoundingClientRect().top - viewportTop,
        });
      }

      const isAtBottom =
        viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 16;
      setActiveTurnId(resolveActiveTurnId(positions, isAtBottom));
    };

    updateActiveTurn();
    viewport.addEventListener('scroll', updateActiveTurn, { passive: true });
    return () => {
      viewport.removeEventListener('scroll', updateActiveTurn);
    };
  }, [turns]);

  const handleSelectTurn = useCallback((turnId: string) => {
    const viewport = viewportRef.current;
    if (viewport === null) {
      return;
    }
    const target = viewport.querySelector<HTMLElement>(`[data-turn-id="${turnId}"]`);
    if (target !== null) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveTurnId(turnId);
    }
  }, []);

  const resolvedActiveTurnId = turns.some((turn) => turn.turnId === activeTurnId)
    ? activeTurnId
    : null;

  return {
    viewportRef,
    turns,
    activeTurnId: resolvedActiveTurnId,
    hoveredTurnId,
    setHoveredTurnId,
    handleSelectTurn,
  };
}
