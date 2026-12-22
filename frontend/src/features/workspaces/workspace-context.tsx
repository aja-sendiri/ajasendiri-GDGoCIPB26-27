import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/context/auth-context';
import { ApiError, setActiveWorkspaceIdProvider } from '@/lib/api-client';
import { WorkspaceContext, type WorkspaceContextValue } from './workspace-context-value';
import {
  computeAfterDeleteWorkspaces,
  shouldApplyWorkspaceLoadResult,
  shouldApplyWorkspaceMutation,
  sortWorkspaces,
} from './workspace-guards';
import {
  createWorkspaceRequest,
  deleteWorkspaceRequest,
  fetchWorkspaces,
  updateWorkspaceRequest,
} from './workspaces.api';
import {
  clearStoredWorkspaceId,
  readStoredWorkspaceId,
  resolveActiveWorkspaceId,
  writeStoredWorkspaceId,
  type UpdateWorkspacePayload,
  type Workspace,
} from './workspaces.types';

export interface WorkspaceProviderProps {
  readonly children: ReactNode;
}

interface WorkspaceState {
  readonly ownerUserId: string | null;
  readonly workspaces: readonly Workspace[];
  readonly activeWorkspaceId: string | null;
  readonly loading: boolean;
  readonly error: string | null;
}

const EMPTY_WORKSPACES: readonly Workspace[] = [];

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function resolveWorkspaceError(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim() !== '') {
    return error.message;
  }
  return fallback;
}

export function WorkspaceProvider({ children }: WorkspaceProviderProps) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [state, setState] = useState<WorkspaceState>({
    ownerUserId: null,
    workspaces: EMPTY_WORKSPACES,
    activeWorkspaceId: null,
    loading: userId !== null,
    error: null,
  });

  const userIdRef = useRef<string | null>(userId);
  const workspacesRef = useRef<readonly Workspace[]>(EMPTY_WORKSPACES);
  const activeWorkspaceIdRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const loadAbortRef = useRef<AbortController | null>(null);

  const isCurrentUserState = state.ownerUserId === userId;
  const workspaces = isCurrentUserState ? state.workspaces : EMPTY_WORKSPACES;
  const activeWorkspaceId = isCurrentUserState ? state.activeWorkspaceId : null;
  const loading = userId !== null && (!isCurrentUserState || state.loading);
  const error = isCurrentUserState ? state.error : null;

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    workspacesRef.current = workspaces;
  }, [workspaces]);

  useEffect(() => {
    activeWorkspaceIdRef.current = activeWorkspaceId;
  }, [activeWorkspaceId]);

  useEffect(() => {
    setActiveWorkspaceIdProvider(() => activeWorkspaceIdRef.current);
    return () => {
      setActiveWorkspaceIdProvider(null);
    };
  }, []);

  const invalidatePendingLoads = useCallback(() => {
    requestSeqRef.current += 1;
    loadAbortRef.current?.abort();
    loadAbortRef.current = null;
  }, []);

  const persistActiveWorkspace = useCallback(
    (targetUserId: string, nextId: string | null) => {
      activeWorkspaceIdRef.current = nextId;
      if (nextId === null) {
        clearStoredWorkspaceId(targetUserId);
      } else {
        writeStoredWorkspaceId(targetUserId, nextId);
      }
    },
    [],
  );

  const loadWorkspaces = useCallback(
    async (targetUserId: string): Promise<void> => {
      invalidatePendingLoads();

      const controller = new AbortController();
      loadAbortRef.current = controller;
      const seq = requestSeqRef.current;

      try {
        const response = await fetchWorkspaces(controller.signal);
        if (
          !shouldApplyWorkspaceLoadResult(
            seq,
            requestSeqRef.current,
            targetUserId,
            userIdRef.current,
            controller.signal.aborted,
          )
        ) {
          return;
        }

        const sorted = sortWorkspaces(response.items);
        const resolvedId = resolveActiveWorkspaceId(
          sorted,
          readStoredWorkspaceId(targetUserId),
        );

        workspacesRef.current = sorted;
        persistActiveWorkspace(targetUserId, resolvedId);
        setState({
          ownerUserId: targetUserId,
          workspaces: sorted,
          activeWorkspaceId: resolvedId,
          loading: false,
          error: null,
        });
      } catch (err: unknown) {
        if (
          isAbortError(err) ||
          !shouldApplyWorkspaceLoadResult(
            seq,
            requestSeqRef.current,
            targetUserId,
            userIdRef.current,
            controller.signal.aborted,
          )
        ) {
          return;
        }

        workspacesRef.current = EMPTY_WORKSPACES;
        activeWorkspaceIdRef.current = null;
        setState({
          ownerUserId: targetUserId,
          workspaces: EMPTY_WORKSPACES,
          activeWorkspaceId: null,
          loading: false,
          error: resolveWorkspaceError(err, 'Gagal memuat daftar workspace.'),
        });
      }
    },
    [invalidatePendingLoads, persistActiveWorkspace],
  );

  useEffect(() => {
    userIdRef.current = userId;
    if (userId === null) {
      invalidatePendingLoads();
      workspacesRef.current = EMPTY_WORKSPACES;
      activeWorkspaceIdRef.current = null;
      return;
    }

    invalidatePendingLoads();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const seq = requestSeqRef.current;

    fetchWorkspaces(controller.signal)
      .then((response) => {
        if (
          !shouldApplyWorkspaceLoadResult(
            seq,
            requestSeqRef.current,
            userId,
            userIdRef.current,
            controller.signal.aborted,
          )
        ) {
          return;
        }
        const sorted = sortWorkspaces(response.items);
        const resolvedId = resolveActiveWorkspaceId(sorted, readStoredWorkspaceId(userId));

        workspacesRef.current = sorted;
        persistActiveWorkspace(userId, resolvedId);
        setState({
          ownerUserId: userId,
          workspaces: sorted,
          activeWorkspaceId: resolvedId,
          loading: false,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (
          isAbortError(err) ||
          !shouldApplyWorkspaceLoadResult(
            seq,
            requestSeqRef.current,
            userId,
            userIdRef.current,
            controller.signal.aborted,
          )
        ) {
          return;
        }
        workspacesRef.current = EMPTY_WORKSPACES;
        activeWorkspaceIdRef.current = null;
        setState({
          ownerUserId: userId,
          workspaces: EMPTY_WORKSPACES,
          activeWorkspaceId: null,
          loading: false,
          error: resolveWorkspaceError(err, 'Gagal memuat daftar workspace.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [userId, invalidatePendingLoads, persistActiveWorkspace]);

  const setActiveWorkspaceId = useCallback(
    (workspaceId: string) => {
      if (userId === null || !workspaces.some((item) => item.id === workspaceId)) {
        return;
      }
      persistActiveWorkspace(userId, workspaceId);
      setState((previous) =>
        previous.ownerUserId === userId
          ? { ...previous, activeWorkspaceId: workspaceId }
          : previous,
      );
    },
    [userId, workspaces, persistActiveWorkspace],
  );

  const refreshWorkspaces = useCallback(async (): Promise<void> => {
    if (userId === null) {
      return;
    }
    setState((previous) => ({
      ...previous,
      ownerUserId: userId,
      loading: true,
      error: null,
    }));
    await loadWorkspaces(userId);
  }, [loadWorkspaces, userId]);

  const createWorkspace = useCallback(
    async (name: string): Promise<Workspace> => {
      const requestUserId = userId;
      const created = await createWorkspaceRequest(name);
      if (requestUserId === null || !shouldApplyWorkspaceMutation(requestUserId, userIdRef.current)) {
        return created;
      }
      invalidatePendingLoads();
      const currentList =
        workspacesRef.current === EMPTY_WORKSPACES ? [] : workspacesRef.current;
      const nextList = sortWorkspaces([
        ...currentList.filter((item) => item.id !== created.id),
        created,
      ]);
      workspacesRef.current = nextList;
      persistActiveWorkspace(requestUserId, created.id);
      setState({
        ownerUserId: requestUserId,
        workspaces: nextList,
        activeWorkspaceId: created.id,
        loading: false,
        error: null,
      });
      return created;
    },
    [userId, invalidatePendingLoads, persistActiveWorkspace],
  );

  const updateWorkspace = useCallback(
    async (id: string, payload: UpdateWorkspacePayload): Promise<Workspace> => {
      const requestUserId = userId;
      const updated = await updateWorkspaceRequest(id, payload);
      if (requestUserId === null || !shouldApplyWorkspaceMutation(requestUserId, userIdRef.current)) {
        return updated;
      }
      invalidatePendingLoads();
      const nextList = sortWorkspaces(
        workspacesRef.current.map((item) => {
          if (item.id === updated.id) {
            return updated;
          }
          if (updated.is_default && item.is_default) {
            return { ...item, is_default: false };
          }
          return item;
        }),
      );
      workspacesRef.current = nextList;
      setState((previous) =>
        previous.ownerUserId === requestUserId
          ? { ...previous, workspaces: nextList }
          : previous,
      );
      return updated;
    },
    [userId, invalidatePendingLoads],
  );

  const deleteWorkspace = useCallback(
    async (id: string): Promise<void> => {
      const requestUserId = userId;
      await deleteWorkspaceRequest(id);
      if (requestUserId === null || !shouldApplyWorkspaceMutation(requestUserId, userIdRef.current)) {
        return;
      }
      invalidatePendingLoads();
      const { remaining, nextActiveId } = computeAfterDeleteWorkspaces(
        workspacesRef.current,
        activeWorkspaceIdRef.current,
        id,
      );
      workspacesRef.current = remaining;
      persistActiveWorkspace(requestUserId, nextActiveId);
      setState((previous) =>
        previous.ownerUserId === requestUserId
          ? { ...previous, workspaces: remaining, activeWorkspaceId: nextActiveId }
          : previous,
      );
    },
    [userId, invalidatePendingLoads, persistActiveWorkspace],
  );

  const activeWorkspace = useMemo(
    () => workspaces.find((item) => item.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      workspaces,
      activeWorkspace,
      activeWorkspaceId,
      loading,
      error,
      setActiveWorkspaceId,
      refreshWorkspaces,
      createWorkspace,
      updateWorkspace,
      deleteWorkspace,
    }),
    [
      workspaces,
      activeWorkspace,
      activeWorkspaceId,
      loading,
      error,
      setActiveWorkspaceId,
      refreshWorkspaces,
      createWorkspace,
      updateWorkspace,
      deleteWorkspace,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
