import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api-client';
import {
  createSkill,
  deleteSkill,
  listSkills,
  updateSkill,
} from '@/features/skills/api/skills-api';
import type {
  CreateSkillPayload,
  SkillResource,
  UpdateSkillPayload,
} from '@/features/skills/types/schema';
import { replaceSkillById } from '@/features/skills/utils/skill-filters';

interface LoadedSkillsState {
  readonly workspaceId: string;
  readonly requestKey: number;
  readonly items: SkillResource[];
  readonly error: string | null;
}

interface TogglingState {
  readonly workspaceId: string | null;
  readonly ids: ReadonlySet<string>;
}

const EMPTY_TOGGLING_IDS: ReadonlySet<string> = new Set();

export interface SaveSkillInput {
  readonly mode: 'create' | 'edit' | 'duplicate';
  readonly editingSkill: SkillResource | null;
  readonly payload: CreateSkillPayload;
}

export interface SaveSkillResult {
  readonly ok: boolean;
  readonly error: string | null;
  readonly stale?: boolean;
  readonly updated?: SkillResource;
}

export interface UseSkillsResult {
  readonly items: SkillResource[];
  readonly showSkeleton: boolean;
  readonly isRefreshing: boolean;
  readonly loadError: string | null;
  readonly togglingIds: ReadonlySet<string>;
  readonly retryLoad: () => void;
  readonly saveSkill: (input: SaveSkillInput) => Promise<SaveSkillResult>;
  readonly inlineUpdateSkill: (
    target: SkillResource,
    patch: UpdateSkillPayload,
  ) => Promise<SaveSkillResult>;
  readonly toggleSkillEnabled: (
    target: SkillResource,
    nextEnabled: boolean,
  ) => Promise<void>;
  readonly removeSkill: (target: SkillResource) => Promise<void>;
}

function resolveSkillMutationError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status === 409) {
    return 'Skill sudah ada.';
  }
  return err instanceof Error ? err.message : fallback;
}

export function useSkills(activeWorkspaceId: string | null): UseSkillsResult {
  const [loadedState, setLoadedState] = useState<LoadedSkillsState | null>(null);
  const [requestKey, setRequestKey] = useState(0);
  const [togglingState, setTogglingState] = useState<TogglingState>({
    workspaceId: activeWorkspaceId,
    ids: EMPTY_TOGGLING_IDS,
  });
  const activeWorkspaceRef = useRef<string | null>(activeWorkspaceId);
  const workspaceGenRef = useRef(0);
  const togglingRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (activeWorkspaceRef.current !== activeWorkspaceId) {
      workspaceGenRef.current += 1;
      togglingRef.current.clear();
    }
    activeWorkspaceRef.current = activeWorkspaceId;
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (activeWorkspaceId === null) {
      return;
    }
    const controller = new AbortController();
    const workspaceId = activeWorkspaceId;
    const currentKey = requestKey;

    listSkills({ workspaceId, signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted || activeWorkspaceRef.current !== workspaceId) {
          return;
        }
        setLoadedState({
          workspaceId,
          requestKey: currentKey,
          items: response.items,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || activeWorkspaceRef.current !== workspaceId) {
          return;
        }
        const message =
          err instanceof Error ? err.message : 'Gagal memuat daftar skill.';
        setLoadedState((prev) => ({
          workspaceId,
          requestKey: currentKey,
          items: prev !== null && prev.workspaceId === workspaceId ? prev.items : [],
          error: message,
        }));
      });

    return () => {
      controller.abort();
    };
  }, [activeWorkspaceId, requestKey]);

  const hasCurrentWorkspaceData =
    activeWorkspaceId !== null &&
    loadedState !== null &&
    loadedState.workspaceId === activeWorkspaceId;

  const isCurrentRequestLoaded =
    hasCurrentWorkspaceData && loadedState.requestKey === requestKey;

  const showSkeleton = activeWorkspaceId !== null && !hasCurrentWorkspaceData;
  const isRefreshing = hasCurrentWorkspaceData && !isCurrentRequestLoaded;
  const items = useMemo(
    () => (hasCurrentWorkspaceData && loadedState !== null ? loadedState.items : []),
    [hasCurrentWorkspaceData, loadedState],
  );
  const loadError =
    hasCurrentWorkspaceData && loadedState !== null ? loadedState.error : null;
  const togglingIds =
    togglingState.workspaceId === activeWorkspaceId ? togglingState.ids : EMPTY_TOGGLING_IDS;

  const retryLoad = useCallback(() => {
    setRequestKey((prev) => prev + 1);
  }, []);

  const saveSkill = useCallback(
    async ({ mode, editingSkill, payload }: SaveSkillInput): Promise<SaveSkillResult> => {
      if (activeWorkspaceId === null) {
        return { ok: false, error: 'Workspace aktif belum tersedia.' };
      }
      const originWorkspaceId = activeWorkspaceId;
      const originGen = workspaceGenRef.current;
      try {
        if (mode === 'edit' && editingSkill !== null) {
          const updated = await updateSkill(originWorkspaceId, editingSkill.id, payload);
          if (workspaceGenRef.current !== originGen) {
            return { ok: false, error: null, stale: true };
          }
          setLoadedState((prev) =>
            prev !== null && prev.workspaceId === originWorkspaceId
              ? { ...prev, items: replaceSkillById(prev.items, editingSkill.id, updated) }
              : prev,
          );
          toast.success(`Skill "${updated.name}" berhasil diperbarui.`);
          return { ok: true, error: null, updated };
        }
        const created = await createSkill(originWorkspaceId, payload);
        if (workspaceGenRef.current !== originGen) {
          return { ok: false, error: null, stale: true };
        }
        setLoadedState((prev) =>
          prev !== null && prev.workspaceId === originWorkspaceId
            ? {
                ...prev,
                items: [...prev.items, created],
              }
            : prev,
        );
        toast.success(`Skill "${created.name}" berhasil dibuat.`);
        return { ok: true, error: null, updated: created };
      } catch (err: unknown) {
        if (workspaceGenRef.current !== originGen) {
          return { ok: false, error: null, stale: true };
        }
        return {
          ok: false,
          error: resolveSkillMutationError(err, 'Gagal menyimpan skill.'),
        };
      }
    },
    [activeWorkspaceId],
  );

  const inlineUpdateSkill = useCallback(
    async (
      target: SkillResource,
      patch: UpdateSkillPayload,
    ): Promise<SaveSkillResult> => {
      if (activeWorkspaceId === null) {
        return { ok: false, error: 'Workspace aktif belum tersedia.' };
      }
      const originWorkspaceId = activeWorkspaceId;
      const originGen = workspaceGenRef.current;
      try {
        const updated = await updateSkill(originWorkspaceId, target.id, patch);
        if (workspaceGenRef.current !== originGen) {
          return { ok: false, error: null, stale: true };
        }
        setLoadedState((prev) =>
          prev !== null && prev.workspaceId === originWorkspaceId
            ? { ...prev, items: replaceSkillById(prev.items, target.id, updated) }
            : prev,
        );
        toast.success(`Skill "${updated.name}" diperbarui.`);
        return { ok: true, error: null, updated };
      } catch (err: unknown) {
        if (workspaceGenRef.current !== originGen) {
          return { ok: false, error: null, stale: true };
        }
        const message = resolveSkillMutationError(err, 'Gagal menyimpan perubahan skill.');
        toast.error(message);
        return { ok: false, error: message };
      }
    },
    [activeWorkspaceId],
  );

  const toggleSkillEnabled = useCallback(
    async (target: SkillResource, nextEnabled: boolean) => {
      if (
        activeWorkspaceId === null ||
        target.is_builtin ||
        togglingRef.current.has(target.id)
      ) {
        return;
      }
      const originWorkspaceId = activeWorkspaceId;
      const originGen = workspaceGenRef.current;
      togglingRef.current.add(target.id);
      setTogglingState({
        workspaceId: originWorkspaceId,
        ids: new Set(togglingRef.current),
      });

      try {
        const updated = await updateSkill(originWorkspaceId, target.id, {
          is_enabled: nextEnabled,
        });
        if (workspaceGenRef.current !== originGen) {
          return;
        }
        setLoadedState((prev) =>
          prev !== null && prev.workspaceId === originWorkspaceId
            ? { ...prev, items: replaceSkillById(prev.items, target.id, updated) }
            : prev,
        );
        toast.success(
          updated.is_enabled
            ? `Skill "${updated.name}" diaktifkan.`
            : `Skill "${updated.name}" dinonaktifkan.`,
        );
      } catch (err: unknown) {
        if (workspaceGenRef.current !== originGen) {
          return;
        }
        toast.error(resolveSkillMutationError(err, 'Gagal memperbarui status skill.'));
      } finally {
        if (workspaceGenRef.current === originGen) {
          togglingRef.current.delete(target.id);
          setTogglingState({
            workspaceId: originWorkspaceId,
            ids: new Set(togglingRef.current),
          });
        }
      }
    },
    [activeWorkspaceId],
  );

  const removeSkill = useCallback(
    async (target: SkillResource) => {
      if (activeWorkspaceId === null) {
        return;
      }
      const originWorkspaceId = activeWorkspaceId;
      const originGen = workspaceGenRef.current;
      try {
        await deleteSkill(originWorkspaceId, target.id);
        if (workspaceGenRef.current !== originGen) {
          return;
        }
        setLoadedState((prev) =>
          prev !== null && prev.workspaceId === originWorkspaceId
            ? {
                ...prev,
                items: prev.items.filter((item) => item.id !== target.id),
              }
            : prev,
        );
        try {
          const refreshed = await listSkills({ workspaceId: originWorkspaceId });
          if (workspaceGenRef.current === originGen) {
            setLoadedState((prev) => ({
              workspaceId: originWorkspaceId,
              requestKey: prev?.requestKey ?? requestKey,
              items: refreshed.items,
              error: null,
            }));
          }
        } catch {
          void 0;
        }
        toast.success(`Skill "${target.name}" berhasil dihapus.`);
      } catch (err: unknown) {
        if (workspaceGenRef.current !== originGen) {
          return;
        }
        toast.error(resolveSkillMutationError(err, 'Gagal menghapus skill.'));
      }
    },
    [activeWorkspaceId, requestKey],
  );

  return {
    items,
    showSkeleton,
    isRefreshing,
    loadError,
    togglingIds,
    retryLoad,
    saveSkill,
    inlineUpdateSkill,
    toggleSkillEnabled,
    removeSkill,
  };
}
