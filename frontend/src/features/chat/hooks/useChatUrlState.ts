import { useCallback, useMemo } from 'react';
import { useQueryState } from 'nuqs';
import { useOptimisticSearchParams } from 'nuqs/adapters/react-router/v8';
import { normalizeUuidParam } from '@/lib/url-state';
import {
  chatConversationParser,
  resolveConversationParamState,
  type ChatConversationParamState,
} from './chat-url-state';

export interface UseChatUrlStateResult {
  readonly conversationId: string | null;
  readonly paramState: ChatConversationParamState;
  readonly selectConversationId: (nextId: string) => void;
  readonly replaceConversationId: (nextId: string) => void;
  readonly clearConversationId: (replace?: boolean) => void;
}

export function useChatUrlState(): UseChatUrlStateResult {
  const [conversationId, setConversationId] = useQueryState(
    'c',
    chatConversationParser,
  );
  const optimisticSearchParams = useOptimisticSearchParams();
  const rawConversationParam = optimisticSearchParams.get('c');

  const paramState = useMemo(
    () => resolveConversationParamState(conversationId, rawConversationParam),
    [conversationId, rawConversationParam],
  );

  const selectConversationId = useCallback(
    (nextId: string) => {
      const normalized = normalizeUuidParam(nextId);
      if (normalized === null) {
        void setConversationId(null, { history: 'replace', shallow: true });
        return;
      }
      void setConversationId(normalized, { history: 'push', shallow: true });
    },
    [setConversationId],
  );

  const replaceConversationId = useCallback(
    (nextId: string) => {
      const normalized = normalizeUuidParam(nextId);
      if (normalized === null) {
        void setConversationId(null, { history: 'replace', shallow: true });
        return;
      }
      void setConversationId(normalized, { history: 'replace', shallow: true });
    },
    [setConversationId],
  );

  const clearConversationId = useCallback(
    (replace = true) => {
      void setConversationId(null, {
        history: replace ? 'replace' : 'push',
        shallow: true,
      });
    },
    [setConversationId],
  );

  return {
    conversationId: paramState.validConversationId,
    paramState,
    selectConversationId,
    replaceConversationId,
    clearConversationId,
  };
}
