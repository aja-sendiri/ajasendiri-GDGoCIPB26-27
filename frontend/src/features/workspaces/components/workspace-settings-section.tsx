import { useState, type FormEvent } from 'react';
import { PlusIcon, RefreshCwIcon } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { useWorkspace } from '../workspace-context-value';
import {
  DEFAULT_WORKSPACE_ICON,
  canDeleteWorkspace,
  hasWorkspaceEditChanges,
  validateWorkspaceName,
  type UpdateWorkspacePayload,
  type Workspace,
  type WorkspaceIcon,
} from '../workspaces.types';
import { CreateWorkspaceDialog } from './create-workspace-dialog';
import { WorkspaceSettingsRow } from './workspace-settings-row';

function resolveActionError(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim() !== '') {
    return error.message;
  }
  return fallback;
}

export function WorkspaceSettingsSection() {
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

  const submitEdit = async (event: FormEvent<HTMLFormElement>, workspace: Workspace) => {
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
    try {
      await updateWorkspace(workspace.id, payload);
      toast.success('Workspace diperbarui', { description: validation.name });
      cancelEdit();
    } catch (err: unknown) {
      setEditingError(resolveActionError(err, 'Gagal memperbarui workspace.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleSetDefault = async (workspace: Workspace) => {
    if (busyId !== null || workspace.is_default) {
      return;
    }

    setBusyId(workspace.id);
    try {
      await updateWorkspace(workspace.id, { is_default: true });
      toast.success('Workspace utama diperbarui', { description: workspace.name });
    } catch (err: unknown) {
      toast.error(resolveActionError(err, 'Gagal mengubah workspace utama.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteTarget === null || busyId !== null) {
      return;
    }

    const target = deleteTarget;
    setDeleteTarget(null);
    setBusyId(target.id);
    try {
      await deleteWorkspace(target.id);
      toast.success('Workspace dihapus', { description: target.name });
    } catch (err: unknown) {
      toast.error(resolveActionError(err, 'Gagal menghapus workspace.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1">
            <CardTitle>
              Daftar <em>Workspace</em>
            </CardTitle>
            <CardDescription>
              Kelola cabang atau ruang kerja usaha Anda. Setiap <em>workspace</em> memisahkan data
              produk, kontak, percakapan AI, berkas konteks, dan draf persetujuan.
            </CardDescription>
          </div>
          <Button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="min-h-11 shrink-0 sm:min-h-9"
          >
            <PlusIcon className="size-4" />
            <span>Tambah Workspace</span>
          </Button>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {error !== null ? (
            <Alert variant="destructive">
              <AlertTitle>Gagal memuat workspace</AlertTitle>
              <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>{error}</span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void refreshWorkspaces()}
                  className="min-h-11 sm:min-h-8"
                >
                  <RefreshCwIcon className="size-4" />
                  <span>Muat ulang</span>
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          {loading && workspaces.length === 0 ? (
            <div className="flex flex-col gap-3" aria-busy="true">
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          ) : null}

          {!loading && error === null && workspaces.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Belum ada <em>workspace</em> terdaftar. Tambahkan <em>workspace</em> pertama Anda
              untuk mulai mengelola operasional.
            </div>
          ) : null}

          {workspaces.map((workspace) => (
            <WorkspaceSettingsRow
              key={workspace.id}
              workspace={workspace}
              isActive={workspace.id === activeWorkspaceId}
              isEditing={editingId === workspace.id}
              isBusy={busyId === workspace.id}
              deleteRule={canDeleteWorkspace(workspaces, workspace)}
              editingName={editingName}
              editingIcon={editingIcon}
              editingError={editingError}
              onEditingNameChange={(value) => {
                setEditingName(value);
                if (editingError !== null) {
                  setEditingError(null);
                }
              }}
              onEditingIconChange={(icon) => {
                setEditingIcon(icon);
                if (editingError !== null) {
                  setEditingError(null);
                }
              }}
              onSubmitEdit={(event, target) => void submitEdit(event, target)}
              onCancelEdit={cancelEdit}
              onSelectActive={setActiveWorkspaceId}
              onStartEdit={startEdit}
              onSetDefault={(target) => void handleSetDefault(target)}
              onRequestDelete={setDeleteTarget}
            />
          ))}
        </CardContent>
      </Card>

      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} />

      <ConfirmActionDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="Hapus workspace ini?"
        description={
          deleteTarget !== null
            ? `Workspace "${deleteTarget.name}" beserta seluruh data terkait di dalamnya akan dihapus permanen.`
            : 'Workspace ini akan dihapus permanen.'
        }
        confirmLabel="Hapus Workspace"
        variant="destructive"
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  );
}
