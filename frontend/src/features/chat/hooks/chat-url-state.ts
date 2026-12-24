import { normalizeUuidParam, uuidParamParser } from '@/lib/url-state';

export const chatConversationParser = uuidParamParser.withOptions({
  history: 'push',
});

export interface ChatConversationParamState {
  readonly hasConversationParam: boolean;
  readonly validConversationId: string | null;
  readonly isInvalidConversationParam: boolean;
}

export function resolveConversationParamState(
  conversationId: string | null,
  rawConversationParam: string | null,
): ChatConversationParamState {
  const hasRawParam =
    rawConversationParam !== null && rawConversationParam.trim() !== '';
  if (conversationId !== null) {
    const normalized = normalizeUuidParam(conversationId);
    if (normalized !== null) {
      return {
        hasConversationParam: true,
        validConversationId: normalized,
        isInvalidConversationParam: false,
      };
    }
    return {
      hasConversationParam: true,
      validConversationId: null,
      isInvalidConversationParam: true,
    };
  }
  if (hasRawParam) {
    return {
      hasConversationParam: true,
      validConversationId: null,
      isInvalidConversationParam: true,
    };
  }
  return {
    hasConversationParam: false,
    validConversationId: null,
    isInvalidConversationParam: false,
  };
}
