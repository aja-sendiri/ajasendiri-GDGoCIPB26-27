import { useCallback } from 'react';
import { debounce, useQueryStates } from 'nuqs';
import {
  DEFAULT_PAGE,
  DEFAULT_SEARCH_DEBOUNCE_MS,
  withPageReset,
} from '@/lib/url-state';
import {
  DEFAULT_FILES_LIMIT,
  DEFAULT_FILES_STATUS,
  DEFAULT_FILES_TYPE,
  buildFilesResetPatch,
  clampFilesPage,
  computeFilesOffset,
  filesListParsers,
  type FilesStatusFilter,
  type FilesTypeFilter,
  type FilesUrlLimit,
} from './files-url-state';

export interface UseFilesUrlStateResult {
  readonly q: string;
  readonly type: FilesTypeFilter;
  readonly status: FilesStatusFilter;
  readonly page: number;
  readonly limit: FilesUrlLimit;
  readonly offset: number;
  readonly hasActiveFilters: boolean;
  readonly setSearchQuery: (nextQuery: string, immediate?: boolean) => void;
  readonly setType: (nextType: FilesTypeFilter) => void;
  readonly setStatus: (nextStatus: FilesStatusFilter) => void;
  readonly setPage: (nextPage: number) => void;
  readonly setLimit: (nextLimit: FilesUrlLimit) => void;
  readonly resetFilters: () => void;
}

export function useFilesUrlState(): UseFilesUrlStateResult {
  const [state, setStates] = useQueryStates(filesListParsers, {
    history: 'replace',
    shallow: true,
    clearOnDefault: true,
  });

  const q = state.q ?? '';
  const type: FilesTypeFilter = state.type ?? DEFAULT_FILES_TYPE;
  const status: FilesStatusFilter = state.status ?? DEFAULT_FILES_STATUS;
  const limit: FilesUrlLimit = state.limit ?? DEFAULT_FILES_LIMIT;
  const page = clampFilesPage(state.page ?? DEFAULT_PAGE, limit);
  const offset = computeFilesOffset(page, limit);
  const hasActiveFilters =
    q.trim() !== '' || type !== DEFAULT_FILES_TYPE || status !== DEFAULT_FILES_STATUS;

  const setSearchQuery = useCallback(
    (nextQuery: string, immediate = false) => {
      const shouldFlush = immediate || nextQuery.trim() === '';
      void setStates(withPageReset({ q: nextQuery }), {
        history: 'replace',
        shallow: true,
        limitUrlUpdates: shouldFlush ? undefined : debounce(DEFAULT_SEARCH_DEBOUNCE_MS),
      });
    },
    [setStates],
  );

  const setType = useCallback(
    (nextType: FilesTypeFilter) => {
      void setStates(withPageReset({ type: nextType }), {
        history: 'replace',
        shallow: true,
      });
    },
    [setStates],
  );

  const setStatus = useCallback(
    (nextStatus: FilesStatusFilter) => {
      void setStates(withPageReset({ status: nextStatus }), {
        history: 'replace',
        shallow: true,
      });
    },
    [setStates],
  );

  const setLimit = useCallback(
    (nextLimit: FilesUrlLimit) => {
      void setStates(withPageReset({ limit: nextLimit }), {
        history: 'replace',
        shallow: true,
      });
    },
    [setStates],
  );

  const setPage = useCallback(
    (nextPage: number) => {
      const clamped = clampFilesPage(nextPage, limit);
      void setStates(
        { page: clamped },
        {
          history: 'replace',
          shallow: true,
        },
      );
    },
    [limit, setStates],
  );

  const resetFilters = useCallback(() => {
    void setStates(buildFilesResetPatch(), {
      history: 'replace',
      shallow: true,
    });
  }, [setStates]);

  return {
    q,
    type,
    status,
    page,
    limit,
    offset,
    hasActiveFilters,
    setSearchQuery,
    setType,
    setStatus,
    setPage,
    setLimit,
    resetFilters,
  };
}
