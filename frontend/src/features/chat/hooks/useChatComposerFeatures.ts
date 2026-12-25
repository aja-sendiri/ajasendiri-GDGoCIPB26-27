import { useEffect, useMemo, useRef } from 'react';
import type { AutocompleteOptions, Trigger } from '@mirayavandiepen/bricka';
import { fetchChatAutocomplete } from '../api/fetchChatAutocomplete';
import {
  createFileMentionTrigger,
  createSlashCommandTrigger,
} from '../utils/chat-composer-triggers';

export const CHAT_AUTOCOMPLETE_IDLE_DELAY_MS = 15_000;

export interface UseChatComposerFeaturesOptions {
  readonly activeWorkspaceId: string | null;
  readonly activeConversationId: string | null;
}

export interface UseChatComposerFeaturesResult {
  readonly triggers: Trigger[];
  readonly autocomplete: AutocompleteOptions;
}

export function useChatComposerFeatures({
  activeWorkspaceId,
  activeConversationId,
}: UseChatComposerFeaturesOptions): UseChatComposerFeaturesResult {
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);

  useEffect(() => {
    activeWorkspaceIdRef.current = activeWorkspaceId;
  }, [activeWorkspaceId]);

  const triggers = useMemo<Trigger[]>(() => {
    const fileTrigger = createFileMentionTrigger({
      getWorkspaceId: () => activeWorkspaceId,
    });
    const slashTrigger = createSlashCommandTrigger({
      getWorkspaceId: () => activeWorkspaceId,
    });
    return [fileTrigger, slashTrigger];
  }, [activeWorkspaceId]);

  const autocomplete = useMemo<AutocompleteOptions>(
    () => ({
      delay: CHAT_AUTOCOMPLETE_IDLE_DELAY_MS,
      minLength: 4,
      contextLength: 500,
      suggest: async ({ text, signal }) => {
        if (activeWorkspaceId === null) {
          return null;
        }
        const suggestions = await fetchChatAutocomplete({
          text,
          workspaceId: activeWorkspaceId,
          conversationId: activeConversationId,
          signal,
        });
        if (signal.aborted || activeWorkspaceIdRef.current !== activeWorkspaceId) {
          return null;
        }
        return suggestions;
      },
    }),
    [activeConversationId, activeWorkspaceId],
  );

  return { triggers, autocomplete };
}
