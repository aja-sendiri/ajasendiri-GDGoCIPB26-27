import { useState, type FormEvent } from 'react';
import {
  CheckIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  StarIcon,
  Trash2Icon,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { useWorkspace } from '../workspace-context-value';
import {
  WORKSPACE_NAME_MAX_LENGTH,
  canDeleteWorkspace,
  validateWorkspaceName,
  type Workspace,
} from '../workspaces.types';
import { CreateWorkspaceDialog } from './create-workspace-dialog';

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
  const [editingError, setEditingError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);

  const startRename = (workspace: Workspace) => {
    setEditingId(workspace.id);
    setEditingName(workspace.name);
    setEditingError(null);
  };

  const cancelRename = () => {
    setEditingId(null);
    setEditingName('');
    setEditingError(null);
  };

  const submitRename = async (event: FormEvent<HTMLFormElement>, workspace: Workspace) => {
    event.preventDefault();
    if (busyId !== null) {
      return;
    }

    const validation = validateWorkspaceName(editingName);
    if (!validation.ok) {
      setEditingError(validation.error);
      return;
    }

    if (validation.name === workspace.name) {
      cancelRename();
      return;
    }

    setBusyId(workspace.id);
    setEditingError(null);
    try {
      await updateWorkspace(workspace.id, { name: validation.name });
      toast.success('Nama workspace diperbarui', { description: validation.name });
      cancelRename();
    } catch (err: unknown) {
      setEditingError(resolveActionError(err, 'Gagal memperbarui nama workspace.'));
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

          {workspaces.map((workspace) => {
            const isActive = workspace.id === activeWorkspaceId;
            const isEditing = editingId === workspace.id;
            const isBusy = busyId === workspace.id;
            const deleteRule = canDeleteWorkspace(workspaces, workspace);

            return (
              <div
                key={workspace.id}
                className="flex flex-col gap-3 rounded-lg border border-border bg-background p-4"
              >
                {isEditing ? (
                  <form
                    onSubmit={(event) => void submitRename(event, workspace)}
                    className="flex flex-col gap-2"
                  >
                    <label
                      htmlFor={`rename-workspace-${workspace.id}`}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Ubah nama <em>workspace</em>
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input
                        id={`rename-workspace-${workspace.id}`}
                        value={editingName}
                        onChange={(event) => {
                          setEditingName(event.target.value);
                          if (editingError !== null) {
                            setEditingError(null);
                          }
                        }}
                        maxLength={WORKSPACE_NAME_MAX_LENGTH}
                        disabled={isBusy}
                        aria-invalid={editingError !== null}
                        className="min-h-11 flex-1 sm:min-h-9"
                      />
                      <div className="flex items-center gap-2">
                        <Button
                          type="submit"
                          disabled={isBusy}
                          className="min-h-11 sm:min-h-9"
                        >
                          {isBusy ? 'Menyimpan...' : 'Simpan'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isBusy}
                          onClick={cancelRename}
                          className="min-h-11 sm:min-h-9"
                        >
                          Batal
                        </Button>
                      </div>
                    </div>
                    {editingError !== null ? (
                      <span className="text-xs text-destructive">{editingError}</span>
                    ) : null}
                  </form>
                ) : (
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium text-foreground">
                          {workspace.name}
                        </span>
                        {workspace.is_default ? <Badge variant="secondary">Utama</Badge> : null}
                        {isActive ? <Badge>Aktif</Badge> : null}
                      </div>
                      {!deleteRule.allowed && deleteRule.reason !== null ? (
                        <span className="text-xs text-muted-foreground">{deleteRule.reason}</span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isActive ? (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => setActiveWorkspaceId(workspace.id)}
                          className="min-h-11 sm:min-h-8"
                        >
                          <CheckIcon className="size-4" />
                          <span>Gunakan</span>
                        </Button>
                      ) : null}

                      <Button
                        type="button"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => startRename(workspace)}
                        className="min-h-11 sm:min-h-8"
                      >
                        <PencilIcon className="size-4" />
                        <span>Ubah nama</span>
                      </Button>

                      {!workspace.is_default ? (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => void handleSetDefault(workspace)}
                          className="min-h-11 sm:min-h-8"
                        >
                          <StarIcon className="size-4" />
                          <span>Jadikan Utama</span>
                        </Button>
                      ) : null}

                      <Button
                        type="button"
                        variant="destructive"
                        disabled={!deleteRule.allowed || isBusy}
                        title={deleteRule.reason ?? undefined}
                        onClick={() => setDeleteTarget(workspace)}
                        className="min-h-11 sm:min-h-8"
                      >
                        <Trash2Icon className="size-4" />
                        <span>Hapus</span>
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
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
