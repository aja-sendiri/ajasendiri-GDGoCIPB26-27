import { useCallback, useMemo } from 'react';
import { debounce, useQueryState, useQueryStates } from 'nuqs';
import { useOptimisticSearchParams } from 'nuqs/adapters/react-router/v8';
import {
  DEFAULT_SEARCH_DEBOUNCE_MS,
  normalizeUuidParam,
  withPageReset,
} from '@/lib/url-state';
import type { ApprovalActionTypeFilter } from '@/features/approvals/components/approval-toolbar';
import type { ApprovalTab } from '@/features/approvals/types/schema';
import {
  approvalsDraftParser,
  approvalsListParsers,
  buildResetFiltersPatch,
  clampApprovalsPage,
  computeApprovalsOffset,
  resolveDraftParamState,
  type ApprovalsListQueryInput,
  type ApprovalsUrlLimit,
  type DraftParamState,
} from './approvals-url-state';

export interface UseApprovalsUrlStateResult {
  readonly status: ApprovalTab;
  readonly type: ApprovalActionTypeFilter;
  readonly q: string;
  readonly page: number;
  readonly limit: ApprovalsUrlLimit;
  readonly offset: number;
  readonly listQuery: ApprovalsListQueryInput;
  readonly draftState: DraftParamState;
  readonly setStatus: (nextStatus: ApprovalTab) => void;
  readonly setType: (nextType: ApprovalActionTypeFilter) => void;
  readonly setSearchQuery: (nextQuery: string, immediate?: boolean) => void;
  readonly setPage: (nextPage: number) => void;
  readonly setLimit: (nextLimit: ApprovalsUrlLimit) => void;
  readonly resetFilters: () => void;
  readonly openDraft: (id: string) => void;
  readonly closeDraft: () => void;
}

export function useApprovalsUrlState(): UseApprovalsUrlStateResult {
  const [listState, setListState] = useQueryStates(approvalsListParsers, {
    history: 'replace',
    shallow: true,
    clearOnDefault: true,
  });
  const [draftId, setDraftId] = useQueryState('draft', approvalsDraftParser);
  const optimisticSearchParams = useOptimisticSearchParams();
  const rawDraftParam = optimisticSearchParams.get('draft');

  const safePage = clampApprovalsPage(listState.page, listState.limit);
  const offset = computeApprovalsOffset(listState.page, listState.limit);

  const listQuery = useMemo<ApprovalsListQueryInput>(
    () => ({
      status: listState.status,
      actionType: listState.type,
      searchQuery: listState.q,
      limit: listState.limit,
      offset,
    }),
    [listState.limit, listState.q, listState.status, listState.type, offset],
  );

  const draftState = useMemo<DraftParamState>(
    () => resolveDraftParamState(draftId, rawDraftParam),
    [draftId, rawDraftParam],
  );

  const setStatus = useCallback(
    (nextStatus: ApprovalTab) => {
      void setListState(withPageReset({ status: nextStatus }), {
        history: 'replace',
        shallow: true,
      });
    },
    [setListState],
  );

  const setType = useCallback(
    (nextType: ApprovalActionTypeFilter) => {
      void setListState(withPageReset({ type: nextType }), {
        history: 'replace',
        shallow: true,
      });
    },
    [setListState],
  );

  const setSearchQuery = useCallback(
    (nextQuery: string, immediate = false) => {
      const shouldFlush = immediate || nextQuery.trim() === '';
      void setListState(withPageReset({ q: nextQuery }), {
        history: 'replace',
        shallow: true,
        limitUrlUpdates: shouldFlush ? undefined : debounce(DEFAULT_SEARCH_DEBOUNCE_MS),
      });
    },
    [setListState],
  );

  const setPage = useCallback(
    (nextPage: number) => {
      const clamped = clampApprovalsPage(nextPage, listState.limit);
      void setListState(
        { page: clamped },
        {
          history: 'replace',
          shallow: true,
        },
      );
    },
    [listState.limit, setListState],
  );

  const setLimit = useCallback(
    (nextLimit: ApprovalsUrlLimit) => {
      void setListState(withPageReset({ limit: nextLimit }), {
        history: 'replace',
        shallow: true,
      });
    },
    [setListState],
  );

  const resetFilters = useCallback(() => {
    void setListState(buildResetFiltersPatch(), {
      history: 'replace',
      shallow: true,
    });
  }, [setListState]);

  const openDraft = useCallback(
    (id: string) => {
      const normalized = normalizeUuidParam(id);
      if (normalized === null) {
        void setDraftId(null, { history: 'replace', shallow: true });
        return;
      }
      void setDraftId(normalized, { history: 'push', shallow: true });
    },
    [setDraftId],
  );

  const closeDraft = useCallback(() => {
    void setDraftId(null, { history: 'replace', shallow: true });
  }, [setDraftId]);

  return {
    status: listState.status,
    type: listState.type,
    q: listState.q,
    page: safePage,
    limit: listState.limit,
    offset,
    listQuery,
    draftState,
    setStatus,
    setType,
    setSearchQuery,
    setPage,
    setLimit,
    resetFilters,
    openDraft,
    closeDraft,
  };
}
