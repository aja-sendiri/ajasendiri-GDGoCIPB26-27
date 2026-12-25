import { apiRequest } from '@/lib/api-client';
import {
  isChatAutocompleteResource,
  type ChatAutocompleteResource,
} from '../types/schema';

export interface FetchChatAutocompleteParams {
  readonly text: string;
  readonly workspaceId: string;
  readonly conversationId?: string | null;
  readonly signal?: AbortSignal;
  readonly request?: typeof apiRequest;
}

const LEADING_PUNCT_RE = /^[.,!?;:)\]}]/;

function normalizeSuggestionSpacing(draft: string, raw: string): string | null {
  const trimmedEnd = raw.trimEnd();
  const body = trimmedEnd.trimStart();
  if (body === '') {
    return null;
  }
  if (/\s$/.test(draft) || LEADING_PUNCT_RE.test(body)) {
    return body;
  }
  return ` ${body}`;
}

export async function fetchChatAutocomplete(
  params: FetchChatAutocompleteParams,
): Promise<string[] | null> {
  if (params.text.trim().length < 4 || params.signal?.aborted) {
    return null;
  }

  const normalizedDraft = params.text.trimStart().slice(-500);
  const doRequest = params.request ?? apiRequest;
  try {
    const response: ChatAutocompleteResource = await doRequest(
      '/api/chat/autocomplete',
      isChatAutocompleteResource,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: normalizedDraft,
          ...(params.conversationId ? { conversation_id: params.conversationId } : {}),
        }),
        workspaceId: params.workspaceId,
        signal: params.signal,
        silent: true,
      },
    );
    if (params.signal?.aborted) {
      return null;
    }
    const normalized = response.suggestions
      .map((item) => normalizeSuggestionSpacing(normalizedDraft, item))
      .filter((item): item is string => item !== null);
    return normalized.length > 0 ? normalized : null;
  } catch {
    return null;
  }
}
