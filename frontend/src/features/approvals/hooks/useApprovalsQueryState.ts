import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SEARCH_DEBOUNCE_MS } from '@/lib/url-state';
import type { ApprovalActionTypeFilter } from '@/features/approvals/components/approval-toolbar';
import type { ApprovalTab } from '@/features/approvals/types/schema';
import {
  DEFAULT_APPROVALS_LIST_QUERY,
  areApprovalsListQueriesEqual,
  type ApprovalsListQueryInput,
  type ApprovalsUrlLimit,
} from './approvals-url-state';

export interface UseApprovalsQueryStateResult {
  readonly activeTab: ApprovalTab;
  readonly actionTypeFilter: ApprovalActionTypeFilter;
  readonly searchQuery: string;
  readonly debouncedQuery: string;
  readonly limit: ApprovalsUrlLimit;
  readonly offset: number;
  readonly activeQueryReady: boolean;
  readonly isSearchPending: boolean;
  readonly isWaitingInitialSync: boolean;
  readonly setActiveTab: (nextTab: ApprovalTab) => void;
  readonly setActionTypeFilter: (nextType: ApprovalActionTypeFilter) => void;
  readonly setSearchQuery: (nextQuery: string) => void;
  readonly syncListQuery: (nextQuery: ApprovalsListQueryInput) => void;
  readonly clearListQuery: () => void;
}

export function useApprovalsQueryState(
  deferListFetch: boolean,
): UseApprovalsQueryStateResult {
  const [localQuery, setLocalQuery] = useState<ApprovalsListQueryInput>(
    DEFAULT_APPROVALS_LIST_QUERY,
  );
  const [syncedQuery, setSyncedQuery] = useState<ApprovalsListQueryInput | null>(null);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const previousSyncedQueryRef = useRef<ApprovalsListQueryInput | null>(null);

  const activeQuery = deferListFetch ? syncedQuery : localQuery;
  const activeTab = activeQuery?.status ?? DEFAULT_APPROVALS_LIST_QUERY.status;
  const actionTypeFilter = activeQuery?.actionType ?? DEFAULT_APPROVALS_LIST_QUERY.actionType;
  const searchQuery = activeQuery?.searchQuery ?? DEFAULT_APPROVALS_LIST_QUERY.searchQuery;
  const limit = activeQuery?.limit ?? DEFAULT_APPROVALS_LIST_QUERY.limit;
  const offset = activeQuery?.offset ?? DEFAULT_APPROVALS_LIST_QUERY.offset;
  const activeQueryReady = activeQuery !== null;

  const setActiveTab = useCallback((nextTab: ApprovalTab) => {
    setLocalQuery((previous) => ({ ...previous, status: nextTab, offset: 0 }));
    setSyncedQuery((previous) =>
      previous === null ? previous : { ...previous, status: nextTab, offset: 0 },
    );
  }, []);

  const setActionTypeFilter = useCallback((nextType: ApprovalActionTypeFilter) => {
    setLocalQuery((previous) => ({ ...previous, actionType: nextType, offset: 0 }));
    setSyncedQuery((previous) =>
      previous === null ? previous : { ...previous, actionType: nextType, offset: 0 },
    );
  }, []);

  const setSearchQuery = useCallback((nextQuery: string) => {
    setLocalQuery((previous) => ({ ...previous, searchQuery: nextQuery, offset: 0 }));
    setSyncedQuery((previous) =>
      previous === null ? previous : { ...previous, searchQuery: nextQuery, offset: 0 },
    );
  }, []);

  const syncListQuery = useCallback((nextQuery: ApprovalsListQueryInput) => {
    const previous = previousSyncedQueryRef.current;
    if (areApprovalsListQueriesEqual(previous, nextQuery)) {
      return;
    }
    previousSyncedQueryRef.current = nextQuery;
    setSyncedQuery(nextQuery);
    const trimmed = nextQuery.searchQuery.trim();
    if (previous === null || trimmed === '') {
      setDebouncedQuery(trimmed);
    }
  }, []);

  const clearListQuery = useCallback(() => {
    previousSyncedQueryRef.current = null;
    setSyncedQuery(null);
    setDebouncedQuery('');
  }, []);

  useEffect(() => {
    if (!activeQueryReady) {
      return;
    }
    const trimmed = searchQuery.trim();
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, trimmed === '' ? 0 : DEFAULT_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [activeQueryReady, searchQuery]);

  const isSearchPending =
    activeQueryReady &&
    searchQuery.trim() !== debouncedQuery &&
    searchQuery.trim() !== '';

  return {
    activeTab,
    actionTypeFilter,
    searchQuery,
    debouncedQuery,
    limit,
    offset,
    activeQueryReady,
    isSearchPending,
    isWaitingInitialSync: deferListFetch && syncedQuery === null,
    setActiveTab,
    setActionTypeFilter,
    setSearchQuery,
    syncListQuery,
    clearListQuery,
  };
}
