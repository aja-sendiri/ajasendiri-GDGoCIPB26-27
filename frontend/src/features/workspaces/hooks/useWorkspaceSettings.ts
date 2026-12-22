import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api-client';
import { useWorkspace } from '../workspace-context-value';
import {
  DEFAULT_WORKSPACE_ICON,
  hasWorkspaceEditChanges,
  validateWorkspaceName,
  type UpdateWorkspacePayload,
  type Workspace,
  type WorkspaceIcon,
} from '../workspaces.types';

function resolveActionError(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim() !== '') {
    return error.message;
  }
  return fallback;
}

export interface UseWorkspaceSettingsResult {
  readonly workspaces: readonly Workspace[];
  readonly activeWorkspaceId: string | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly createOpen: boolean;
  readonly setCreateOpen: (open: boolean) => void;
  readonly editingId: string | null;
  readonly editingName: string;
  readonly editingIcon: WorkspaceIcon;
  readonly editingError: string | null;
  readonly busyId: string | null;
  readonly deleteTarget: Workspace | null;
  readonly setDeleteTarget: (workspace: Workspace | null) => void;
  readonly selectActive: (workspaceId: string) => void;
  readonly refresh: () => void;
  readonly startEdit: (workspace: Workspace) => void;
  readonly cancelEdit: () => void;
  readonly handleEditingNameChange: (value: string) => void;
  readonly handleEditingIconChange: (icon: WorkspaceIcon) => void;
  readonly submitEdit: (event: FormEvent<HTMLFormElement>, workspace: Workspace) => void;
  readonly handleSetDefault: (workspace: Workspace) => void;
  readonly handleConfirmDelete: () => void;
}

export function useWorkspaceSettings(): UseWorkspaceSettingsResult {
  const {
    workspaces,
    activeWorkspaceId,
    loading,
    error,
    setActiveWorkspaceId,
    refreshWorkspaces,
    updateWorkspace,
    deleteWorkspace,
  } = useWorkspace();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingIcon, setEditingIcon] = useState<WorkspaceIcon>(DEFAULT_WORKSPACE_ICON);
  const [editingError, setEditingError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);

  const startEdit = (workspace: Workspace) => {
    setEditingId(workspace.id);
    setEditingName(workspace.name);
    setEditingIcon(workspace.icon);
    setEditingError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingName('');
    setEditingIcon(DEFAULT_WORKSPACE_ICON);
    setEditingError(null);
  };

  const handleEditingNameChange = (value: string) => {
    setEditingName(value);
    if (editingError !== null) {
      setEditingError(null);
    }
  };

  const handleEditingIconChange = (icon: WorkspaceIcon) => {
    setEditingIcon(icon);
    if (editingError !== null) {
      setEditingError(null);
    }
  };

  const submitEdit = (event: FormEvent<HTMLFormElement>, workspace: Workspace) => {
    event.preventDefault();
    if (busyId !== null) {
      return;
    }

    const validation = validateWorkspaceName(editingName);
    if (!validation.ok) {
      setEditingError(validation.error);
      return;
    }

    if (!hasWorkspaceEditChanges(workspace, validation.name, editingIcon)) {
      cancelEdit();
      return;
    }

    const payload: UpdateWorkspacePayload = {
      ...(validation.name !== workspace.name ? { name: validation.name } : {}),
      ...(editingIcon !== workspace.icon ? { icon: editingIcon } : {}),
    };

    setBusyId(workspace.id);
    setEditingError(null);
    void (async () => {
      try {
        await updateWorkspace(workspace.id, payload);
        toast.success('Workspace diperbarui', { description: validation.name });
        cancelEdit();
      } catch (err: unknown) {
        setEditingError(resolveActionError(err, 'Gagal memperbarui workspace.'));
      } finally {
        setBusyId(null);
      }
    })();
  };

  const handleSetDefault = (workspace: Workspace) => {
    if (busyId !== null || workspace.is_default) {
      return;
    }

    setBusyId(workspace.id);
    void (async () => {
      try {
        await updateWorkspace(workspace.id, { is_default: true });
        toast.success('Workspace utama diperbarui', { description: workspace.name });
      } catch (err: unknown) {
        toast.error(resolveActionError(err, 'Gagal mengubah workspace utama.'));
      } finally {
        setBusyId(null);
      }
    })();
  };

  const handleConfirmDelete = () => {
    if (deleteTarget === null || busyId !== null) {
      return;
    }

    const target = deleteTarget;
    setDeleteTarget(null);
    setBusyId(target.id);
    void (async () => {
      try {
        await deleteWorkspace(target.id);
        toast.success('Workspace dihapus', { description: target.name });
      } catch (err: unknown) {
        toast.error(resolveActionError(err, 'Gagal menghapus workspace.'));
      } finally {
        setBusyId(null);
      }
    })();
  };

  const refresh = () => {
    void refreshWorkspaces();
  };

  return {
    workspaces,
    activeWorkspaceId,
    loading,
    error,
    createOpen,
    setCreateOpen,
    editingId,
    editingName,
    editingIcon,
    editingError,
    busyId,
    deleteTarget,
    setDeleteTarget,
    selectActive: setActiveWorkspaceId,
    refresh,
    startEdit,
    cancelEdit,
    handleEditingNameChange,
    handleEditingIconChange,
    submitEdit,
    handleSetDefault,
    handleConfirmDelete,
  };
}
