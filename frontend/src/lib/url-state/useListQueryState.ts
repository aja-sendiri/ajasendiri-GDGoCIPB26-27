import { useCallback } from 'react';
import {
  debounce,
  useQueryStates,
  type Options,
  type UseQueryStatesKeysMap,
  type Values,
} from 'nuqs';
import {
  DEFAULT_PAGE,
  DEFAULT_SEARCH_DEBOUNCE_MS,
  withPageReset,
  type SortOrder,
} from './parsers';

type ListQueryKeysMap = UseQueryStatesKeysMap & {
  readonly q: UseQueryStatesKeysMap[string];
  readonly page: UseQueryStatesKeysMap[string];
  readonly limit: UseQueryStatesKeysMap[string];
  readonly sort: UseQueryStatesKeysMap[string];
  readonly order: UseQueryStatesKeysMap[string];
};

export interface UseListQueryStateOptions {
  readonly debounceMs?: number;
  readonly history?: Options['history'];
  readonly shallow?: Options['shallow'];
}

export function useListQueryState<TMap extends ListQueryKeysMap>(
  parsers: TMap,
  options: UseListQueryStateOptions = {},
) {
  const debounceMs = options.debounceMs ?? DEFAULT_SEARCH_DEBOUNCE_MS;
  const history = options.history ?? 'replace';
  const shallow = options.shallow ?? true;

  const [state, setStates] = useQueryStates(parsers, {
    history,
    shallow,
    clearOnDefault: true,
  });

  const setSearch = useCallback(
    (nextQuery: string, immediate = false) => {
      const shouldFlush = immediate || nextQuery.trim() === '';
      void setStates(withPageReset({ q: nextQuery } as Partial<Values<TMap>>), {
        history,
        shallow,
        limitUrlUpdates: shouldFlush ? undefined : debounce(debounceMs),
      });
    },
    [debounceMs, history, setStates, shallow],
  );

  const setPage = useCallback(
    (nextPage: number) => {
      const safePage = Number.isFinite(nextPage)
        ? Math.max(DEFAULT_PAGE, Math.trunc(nextPage))
        : DEFAULT_PAGE;
      void setStates({ page: safePage } as Partial<Values<TMap>>, {
        history,
        shallow,
      });
    },
    [history, setStates, shallow],
  );

  const setLimit = useCallback(
    (nextLimit: Values<TMap>['limit']) => {
      void setStates(withPageReset({ limit: nextLimit } as Partial<Values<TMap>>), {
        history,
        shallow,
      });
    },
    [history, setStates, shallow],
  );

  const setSort = useCallback(
    (nextSort: Values<TMap>['sort'], nextOrder?: SortOrder) => {
      const patch =
        nextOrder !== undefined
          ? { sort: nextSort, order: nextOrder }
          : { sort: nextSort };
      void setStates(withPageReset(patch as Partial<Values<TMap>>), {
        history,
        shallow,
      });
    },
    [history, setStates, shallow],
  );

  const setFilters = useCallback(
    (patch: Partial<Values<TMap>>) => {
      void setStates(withPageReset(patch), {
        history,
        shallow,
      });
    },
    [history, setStates, shallow],
  );

  const resetFilters = useCallback(() => {
    void setStates(null, {
      history,
      shallow,
    });
  }, [history, setStates, shallow]);

  return {
    state,
    setStates,
    setSearch,
    setPage,
    setLimit,
    setSort,
    setFilters,
    resetFilters,
  };
}
