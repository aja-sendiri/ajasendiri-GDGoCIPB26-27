import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

export const CHAT_HISTORY_SEARCH_DEBOUNCE_MS = 500;

export interface UseChatHistorySearchOptions {
  readonly searchQuery: string;
  readonly onSearchChange: (value: string) => void;
  readonly debounceMs?: number;
}

export interface UseChatHistorySearchResult {
  readonly draftQuery: string;
  readonly setDraftQuery: (value: string) => void;
  readonly hasInputValue: boolean;
  readonly handleSearchSubmit: (event: FormEvent<HTMLFormElement>) => void;
  readonly handleClearSearch: () => void;
}

export function useChatHistorySearch({
  searchQuery,
  onSearchChange,
  debounceMs = CHAT_HISTORY_SEARCH_DEBOUNCE_MS,
}: UseChatHistorySearchOptions): UseChatHistorySearchResult {
  const [draftQuery, setDraftQuery] = useState(searchQuery);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearchChangeRef = useRef(onSearchChange);
  const latestSearchQueryRef = useRef(searchQuery);
  const hasInputValue = draftQuery !== '' || searchQuery !== '';

  useEffect(() => {
    onSearchChangeRef.current = onSearchChange;
  }, [onSearchChange]);

  useEffect(() => {
    latestSearchQueryRef.current = searchQuery;
  }, [searchQuery]);

  const cancelPendingDebounce = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (draftQuery === latestSearchQueryRef.current) {
      return;
    }
    cancelPendingDebounce();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      onSearchChangeRef.current(draftQuery);
    }, debounceMs);

    return () => {
      cancelPendingDebounce();
    };
  }, [cancelPendingDebounce, debounceMs, draftQuery]);

  const handleSearchSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      cancelPendingDebounce();
      onSearchChange(draftQuery);
    },
    [cancelPendingDebounce, draftQuery, onSearchChange],
  );

  const handleClearSearch = useCallback(() => {
    cancelPendingDebounce();
    latestSearchQueryRef.current = '';
    setDraftQuery('');
    onSearchChange('');
  }, [cancelPendingDebounce, onSearchChange]);

  return {
    draftQuery,
    setDraftQuery,
    hasInputValue,
    handleSearchSubmit,
    handleClearSearch,
  };
}
