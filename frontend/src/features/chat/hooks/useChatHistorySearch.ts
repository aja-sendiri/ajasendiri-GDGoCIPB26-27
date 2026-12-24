import { useCallback, useState, type FormEvent } from 'react';

export interface UseChatHistorySearchOptions {
  readonly searchQuery: string;
  readonly onSearchChange: (value: string) => void;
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
}: UseChatHistorySearchOptions): UseChatHistorySearchResult {
  const [draftQuery, setDraftQuery] = useState(searchQuery);
  const hasInputValue = draftQuery !== '' || searchQuery !== '';

  const handleSearchSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      onSearchChange(draftQuery);
    },
    [draftQuery, onSearchChange],
  );

  const handleClearSearch = useCallback(() => {
    setDraftQuery('');
    onSearchChange('');
  }, [onSearchChange]);

  return {
    draftQuery,
    setDraftQuery,
    hasInputValue,
    handleSearchSubmit,
    handleClearSearch,
  };
}
