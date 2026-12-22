import { PlusIcon, RefreshCwIcon } from 'lucide-react';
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
import { useWorkspaceSettings } from '../hooks/useWorkspaceSettings';
import { canDeleteWorkspace } from '../workspaces.types';
import { CreateWorkspaceDialog } from './create-workspace-dialog';
import { WorkspaceSettingsRow } from './workspace-settings-row';

export function WorkspaceSettingsSection() {
  const {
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
    selectActive,
    refresh,
    startEdit,
    cancelEdit,
    handleEditingNameChange,
    handleEditingIconChange,
    submitEdit,
    handleSetDefault,
    handleConfirmDelete,
  } = useWorkspaceSettings();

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
                  onClick={refresh}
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
              onEditingNameChange={handleEditingNameChange}
              onEditingIconChange={handleEditingIconChange}
              onSubmitEdit={submitEdit}
              onCancelEdit={cancelEdit}
              onSelectActive={selectActive}
              onStartEdit={startEdit}
              onSetDefault={handleSetDefault}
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
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
