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

function sortWorkspaces(items: readonly Workspace[]): Workspace[] {
  return [...items].sort((left, right) => {
    if (left.is_default !== right.is_default) {
      return left.is_default ? -1 : 1;
    }
    return left.created_at.localeCompare(right.created_at);
  });
}

export function WorkspaceProvider({ children }: WorkspaceProviderProps) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [state, setState] = useState<WorkspaceState>({
    ownerUserId: null,
    workspaces: [],
    activeWorkspaceId: null,
    loading: userId !== null,
    error: null,
  });

  const activeWorkspaceIdRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const loadAbortRef = useRef<AbortController | null>(null);

  const isCurrentUserState = state.ownerUserId === userId;
  const workspaces = isCurrentUserState ? state.workspaces : EMPTY_WORKSPACES;
  const activeWorkspaceId = isCurrentUserState ? state.activeWorkspaceId : null;
  const loading = userId !== null && (!isCurrentUserState || state.loading);
  const error = isCurrentUserState ? state.error : null;

  useEffect(() => {
    activeWorkspaceIdRef.current = activeWorkspaceId;
  }, [activeWorkspaceId]);

  useEffect(() => {
    setActiveWorkspaceIdProvider(() => activeWorkspaceIdRef.current);
    return () => {
      setActiveWorkspaceIdProvider(null);
    };
  }, []);

  const loadWorkspaces = useCallback(async (targetUserId: string): Promise<void> => {
    loadAbortRef.current?.abort();

    const controller = new AbortController();
    loadAbortRef.current = controller;
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;

    try {
      const response = await fetchWorkspaces(controller.signal);
      if (controller.signal.aborted || seq !== requestSeqRef.current) {
        return;
      }

      const sorted = sortWorkspaces(response.items);
      const storedId = readStoredWorkspaceId(targetUserId);
      const resolvedId = resolveActiveWorkspaceId(sorted, storedId);

      activeWorkspaceIdRef.current = resolvedId;
      if (resolvedId !== null) {
        writeStoredWorkspaceId(targetUserId, resolvedId);
      } else {
        clearStoredWorkspaceId(targetUserId);
      }
      setState({
        ownerUserId: targetUserId,
        workspaces: sorted,
        activeWorkspaceId: resolvedId,
        loading: false,
        error: null,
      });
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err) || seq !== requestSeqRef.current) {
        return;
      }

      activeWorkspaceIdRef.current = null;
      setState({
        ownerUserId: targetUserId,
        workspaces: [],
        activeWorkspaceId: null,
        loading: false,
        error: resolveWorkspaceError(err, 'Gagal memuat daftar workspace.'),
      });
    }
  }, []);

  useEffect(() => {
    if (userId === null) {
      activeWorkspaceIdRef.current = null;
      loadAbortRef.current?.abort();
      return;
    }

    const controller = new AbortController();
    loadAbortRef.current?.abort();
    loadAbortRef.current = controller;
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;

    fetchWorkspaces(controller.signal)
      .then((response) => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) {
          return;
        }
        const sorted = sortWorkspaces(response.items);
        const storedId = readStoredWorkspaceId(userId);
        const resolvedId = resolveActiveWorkspaceId(sorted, storedId);

        activeWorkspaceIdRef.current = resolvedId;
        if (resolvedId !== null) {
          writeStoredWorkspaceId(userId, resolvedId);
        } else {
          clearStoredWorkspaceId(userId);
        }
        setState({
          ownerUserId: userId,
          workspaces: sorted,
          activeWorkspaceId: resolvedId,
          loading: false,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err) || seq !== requestSeqRef.current) {
          return;
        }
        activeWorkspaceIdRef.current = null;
        setState({
          ownerUserId: userId,
          workspaces: [],
          activeWorkspaceId: null,
          loading: false,
          error: resolveWorkspaceError(err, 'Gagal memuat daftar workspace.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [userId]);

  const applyActiveWorkspaceId = useCallback(
    (nextId: string | null) => {
      activeWorkspaceIdRef.current = nextId;
      if (userId !== null) {
        if (nextId === null) {
          clearStoredWorkspaceId(userId);
        } else {
          writeStoredWorkspaceId(userId, nextId);
        }
      }
      setState((previous) =>
        previous.ownerUserId === userId
          ? { ...previous, activeWorkspaceId: nextId }
          : previous,
      );
    },
    [userId],
  );

  const setActiveWorkspaceId = useCallback(
    (workspaceId: string) => {
      if (!workspaces.some((item) => item.id === workspaceId)) {
        return;
      }
      applyActiveWorkspaceId(workspaceId);
    },
    [workspaces, applyActiveWorkspaceId],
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
      const created = await createWorkspaceRequest(name);
      activeWorkspaceIdRef.current = created.id;
      if (userId !== null) {
        writeStoredWorkspaceId(userId, created.id);
      }
      setState((previous) => ({
        ownerUserId: userId,
        workspaces: sortWorkspaces([
          ...(previous.ownerUserId === userId ? previous.workspaces : []),
          created,
        ]),
        activeWorkspaceId: created.id,
        loading: false,
        error: null,
      }));
      return created;
    },
    [userId],
  );

  const updateWorkspace = useCallback(
    async (id: string, payload: UpdateWorkspacePayload): Promise<Workspace> => {
      const updated = await updateWorkspaceRequest(id, payload);
      setState((previous) => {
        if (previous.ownerUserId !== userId) {
          return previous;
        }
        return {
          ...previous,
          workspaces: sortWorkspaces(
            previous.workspaces.map((item) => {
              if (item.id === updated.id) {
                return updated;
              }
              if (updated.is_default && item.is_default) {
                return { ...item, is_default: false };
              }
              return item;
            }),
          ),
        };
      });
      return updated;
    },
    [userId],
  );

  const deleteWorkspace = useCallback(
    async (id: string): Promise<void> => {
      await deleteWorkspaceRequest(id);
      setState((previous) => {
        if (previous.ownerUserId !== userId) {
          return previous;
        }
        const remaining = sortWorkspaces(previous.workspaces.filter((item) => item.id !== id));
        const nextActiveId =
          previous.activeWorkspaceId === id
            ? resolveActiveWorkspaceId(remaining, null)
            : previous.activeWorkspaceId;
        activeWorkspaceIdRef.current = nextActiveId;
        if (userId !== null) {
          if (nextActiveId === null) {
            clearStoredWorkspaceId(userId);
          } else {
            writeStoredWorkspaceId(userId, nextActiveId);
          }
        }
        return {
          ...previous,
          workspaces: remaining,
          activeWorkspaceId: nextActiveId,
        };
      });
    },
    [userId],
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
