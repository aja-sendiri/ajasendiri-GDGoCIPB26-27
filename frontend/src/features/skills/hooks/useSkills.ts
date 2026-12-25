import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { createSkill, deleteSkill, listSkills, updateSkill } from '../api/skills-api';
import type { CreateSkillPayload, SkillResource } from '../types/schema';

interface LoadedSkillsState {
  readonly workspaceId: string;
  readonly requestKey: number;
  readonly items: SkillResource[];
  readonly error: string | null;
}

export interface SaveSkillInput {
  readonly mode: 'create' | 'edit' | 'duplicate';
  readonly editingSkill: SkillResource | null;
  readonly payload: CreateSkillPayload;
}

export interface SaveSkillResult {
  readonly ok: boolean;
  readonly error: string | null;
  readonly stale?: boolean;
}

export interface UseSkillsResult {
  readonly items: SkillResource[];
  readonly showSkeleton: boolean;
  readonly loadError: string | null;
  readonly retryLoad: () => void;
  readonly saveSkill: (input: SaveSkillInput) => Promise<SaveSkillResult>;
  readonly removeSkill: (target: SkillResource) => Promise<void>;
}

export function useSkills(activeWorkspaceId: string | null): UseSkillsResult {
  const [loadedState, setLoadedState] = useState<LoadedSkillsState | null>(null);
  const [requestKey, setRequestKey] = useState(0);
  const activeWorkspaceRef = useRef<string | null>(activeWorkspaceId);

  useEffect(() => {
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
        setLoadedState({
          workspaceId,
          requestKey: currentKey,
          items: [],
          error: message,
        });
      });

    return () => {
      controller.abort();
    };
  }, [activeWorkspaceId, requestKey]);

  const isCurrentWorkspaceLoaded =
    activeWorkspaceId !== null &&
    loadedState !== null &&
    loadedState.workspaceId === activeWorkspaceId &&
    loadedState.requestKey === requestKey;

  const showSkeleton = activeWorkspaceId !== null && !isCurrentWorkspaceLoaded;
  const items = useMemo(
    () => (isCurrentWorkspaceLoaded && loadedState !== null ? loadedState.items : []),
    [isCurrentWorkspaceLoaded, loadedState],
  );
  const loadError =
    isCurrentWorkspaceLoaded && loadedState !== null ? loadedState.error : null;

  const retryLoad = useCallback(() => {
    setRequestKey((prev) => prev + 1);
  }, []);

  const saveSkill = useCallback(
    async ({ mode, editingSkill, payload }: SaveSkillInput): Promise<SaveSkillResult> => {
      if (activeWorkspaceId === null) {
        return { ok: false, error: 'Workspace aktif belum tersedia.' };
      }
      const originWorkspaceId = activeWorkspaceId;
      try {
        if (mode === 'edit' && editingSkill !== null) {
          const updated = await updateSkill(originWorkspaceId, editingSkill.id, payload);
          if (activeWorkspaceRef.current !== originWorkspaceId) {
            return { ok: false, error: null, stale: true };
          }
          setLoadedState((prev) =>
            prev !== null && prev.workspaceId === originWorkspaceId
              ? {
                  ...prev,
                  items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
                }
              : prev,
          );
          toast.success(`Skill "${updated.name}" berhasil diperbarui.`);
        } else {
          const created = await createSkill(originWorkspaceId, payload);
          if (activeWorkspaceRef.current !== originWorkspaceId) {
            return { ok: false, error: null, stale: true };
          }
          setLoadedState((prev) => {
            if (prev === null || prev.workspaceId !== originWorkspaceId) {
              return prev;
            }
            const builtins = prev.items.filter((item) => item.is_builtin);
            const customs = prev.items.filter((item) => !item.is_builtin);
            return {
              ...prev,
              items: [...builtins, created, ...customs],
            };
          });
          toast.success(`Skill "${created.name}" berhasil dibuat.`);
        }
        return { ok: true, error: null };
      } catch (err: unknown) {
        if (activeWorkspaceRef.current !== originWorkspaceId) {
          return { ok: false, error: null, stale: true };
        }
        const message =
          err instanceof Error ? err.message : 'Gagal menyimpan skill.';
        return { ok: false, error: message };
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
      try {
        await deleteSkill(originWorkspaceId, target.id);
        if (activeWorkspaceRef.current !== originWorkspaceId) {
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
        toast.success(`Skill "${target.name}" berhasil dihapus.`);
      } catch (err: unknown) {
        if (activeWorkspaceRef.current !== originWorkspaceId) {
          return;
        }
        const message =
          err instanceof Error ? err.message : 'Gagal menghapus skill.';
        toast.error(message);
      }
    },
    [activeWorkspaceId],
  );

  return {
    items,
    showSkeleton,
    loadError,
    retryLoad,
    saveSkill,
    removeSkill,
  };
}
