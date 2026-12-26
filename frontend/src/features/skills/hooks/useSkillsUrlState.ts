import { useCallback } from 'react';
import { debounce, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import type { SkillStatusFilter } from '@/features/skills/utils/skill-filters';

const SKILL_STATUS_VALUES = ['all', 'enabled', 'disabled'] as const;
const SEARCH_DEBOUNCE_MS = 250;

export const skillsUrlParsers = {
  q: parseAsString.withDefault(''),
  status: parseAsStringLiteral(SKILL_STATUS_VALUES).withDefault('all'),
};

export interface UseSkillsUrlStateResult {
  readonly searchQuery: string;
  readonly statusFilter: SkillStatusFilter;
  readonly hasActiveFilter: boolean;
  readonly setSearchQuery: (nextQuery: string, immediate?: boolean) => void;
  readonly setStatusFilter: (nextStatus: SkillStatusFilter) => void;
  readonly resetFilters: () => void;
}

export function useSkillsUrlState(): UseSkillsUrlStateResult {
  const [state, setStates] = useQueryStates(skillsUrlParsers, {
    history: 'replace',
    shallow: true,
    clearOnDefault: true,
  });

  const searchQuery = state.q;
  const statusFilter: SkillStatusFilter = state.status;
  const hasActiveFilter = statusFilter !== 'all' || searchQuery.trim() !== '';

  const setSearchQuery = useCallback(
    (nextQuery: string, immediate = false) => {
      const shouldFlush = immediate || nextQuery.trim() === '';
      void setStates(
        { q: nextQuery },
        {
          history: 'replace',
          shallow: true,
          limitUrlUpdates: shouldFlush ? undefined : debounce(SEARCH_DEBOUNCE_MS),
        },
      );
    },
    [setStates],
  );

  const setStatusFilter = useCallback(
    (nextStatus: SkillStatusFilter) => {
      void setStates(
        { status: nextStatus },
        {
          history: 'replace',
          shallow: true,
        },
      );
    },
    [setStates],
  );

  const resetFilters = useCallback(() => {
    void setStates(
      { q: '', status: 'all' },
      {
        history: 'replace',
        shallow: true,
      },
    );
  }, [setStates]);

  return {
    searchQuery,
    statusFilter,
    hasActiveFilter,
    setSearchQuery,
    setStatusFilter,
    resetFilters,
  };
}
