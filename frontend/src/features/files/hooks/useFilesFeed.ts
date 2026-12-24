import { useCallback, useEffect, useRef, useState } from 'react';
import { listContextFiles } from '@/features/chat/api/listContextFiles';
import type { ContextFileResource } from '@/features/chat/types/schema';
import { ApiError } from '@/lib/api-client';
import {
  buildFilesFeedQueryKey,
  shouldSkipFilesStaleOffsetFetch,
  type FilesStatusFilter,
  type FilesTypeFilter,
  type FilesUrlLimit,
} from './files-url-state';

export type FilesFeedStatus = 'loading' | 'ready' | 'error';

interface FilesFeedSnapshot {
  readonly workspaceId: string | null;
  readonly queryKey: string | null;
  readonly status: FilesFeedStatus;
  readonly items: readonly ContextFileResource[];
  readonly total: number;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
}

export interface UseFilesFeedOptions {
  readonly activeWorkspaceId: string | null;
  readonly type: FilesTypeFilter;
  readonly status: FilesStatusFilter;
  readonly q: string;
  readonly limit: FilesUrlLimit;
  readonly offset: number;
}

export interface UseFilesFeedResult {
  readonly status: FilesFeedStatus;
  readonly items: readonly ContextFileResource[];
  readonly total: number;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
  readonly refresh: () => void;
  readonly retry: () => void;
}

const INITIAL_FEED_SNAPSHOT: FilesFeedSnapshot = {
  workspaceId: null,
  queryKey: null,
  status: 'loading',
  items: [],
  total: 0,
  errorMessage: null,
  isRefreshing: false,
};

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function resolveErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.message.trim() !== '') {
    return error.message;
  }
  return 'Gagal memuat daftar file. Silakan coba lagi.';
}

export function useFilesFeed({
  activeWorkspaceId,
  type,
  status,
  q,
  limit,
  offset,
}: UseFilesFeedOptions): UseFilesFeedResult {
  const [snapshot, setSnapshot] = useState<FilesFeedSnapshot>(INITIAL_FEED_SNAPSHOT);
  const [revision, setRevision] = useState(0);
  const requestSeqRef = useRef(0);
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const previousWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const queryKey = buildFilesFeedQueryKey(activeWorkspaceId, type, status, q, limit, offset);

  useEffect(() => {
    activeWorkspaceIdRef.current = activeWorkspaceId;
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (activeWorkspaceId === null) {
      previousWorkspaceIdRef.current = null;
      return;
    }

    if (shouldSkipFilesStaleOffsetFetch(previousWorkspaceIdRef.current, activeWorkspaceId, offset)) {
      return;
    }
    previousWorkspaceIdRef.current = activeWorkspaceId;

    const controller = new AbortController();
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    const targetWorkspaceId = activeWorkspaceId;
    const targetQueryKey = queryKey;

    void (async () => {
      try {
        const data = await listContextFiles({
          workspaceId: targetWorkspaceId,
          ...(type !== 'all' ? { source_type: type } : {}),
          ...(status !== 'all' ? { ai_status: status } : {}),
          ...(q.trim() !== '' ? { q: q.trim() } : {}),
          limit,
          offset,
          signal: controller.signal,
        });
        if (
          controller.signal.aborted ||
          requestSeqRef.current !== requestSeq ||
          activeWorkspaceIdRef.current !== targetWorkspaceId
        ) {
          return;
        }
        setSnapshot({
          workspaceId: targetWorkspaceId,
          queryKey: targetQueryKey,
          status: 'ready',
          items: data.items,
          total: data.total ?? data.items.length,
          errorMessage: null,
          isRefreshing: false,
        });
      } catch (error) {
        if (
          isAbortError(error) ||
          controller.signal.aborted ||
          requestSeqRef.current !== requestSeq ||
          activeWorkspaceIdRef.current !== targetWorkspaceId
        ) {
          return;
        }
        setSnapshot((previous) => {
          const sameKey =
            previous.workspaceId === targetWorkspaceId && previous.queryKey === targetQueryKey;
          return {
            workspaceId: targetWorkspaceId,
            queryKey: targetQueryKey,
            status: 'error',
            items: sameKey ? previous.items : [],
            total: sameKey ? previous.total : 0,
            errorMessage: resolveErrorMessage(error),
            isRefreshing: false,
          };
        });
      }
    })();

    return () => {
      controller.abort();
    };
  }, [activeWorkspaceId, limit, offset, q, queryKey, revision, status, type]);

  const triggerReload = useCallback(() => {
    setSnapshot((previous) => {
      if (previous.queryKey !== queryKey) {
        return previous;
      }
      return {
        ...previous,
        isRefreshing: true,
      };
    });
    setRevision((count) => count + 1);
  }, [queryKey]);

  const sameWorkspace = snapshot.workspaceId === activeWorkspaceId;
  const sameQueryKey = sameWorkspace && snapshot.queryKey === queryKey;

  if (activeWorkspaceId === null) {
    return {
      status: 'loading',
      items: [],
      total: 0,
      errorMessage: null,
      isRefreshing: false,
      refresh: triggerReload,
      retry: triggerReload,
    };
  }

  return {
    status: sameQueryKey ? snapshot.status : 'loading',
    items: sameQueryKey ? snapshot.items : [],
    total: sameQueryKey ? snapshot.total : 0,
    errorMessage: sameQueryKey ? snapshot.errorMessage : null,
    isRefreshing: sameQueryKey ? snapshot.isRefreshing : false,
    refresh: triggerReload,
    retry: triggerReload,
  };
}
