import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api-client';
import { useWorkspace } from '../workspace-context-value';
import { WorkspaceIconPicker } from '../workspace-icons';
import {
  DEFAULT_WORKSPACE_ICON,
  WORKSPACE_NAME_MAX_LENGTH,
  validateWorkspaceName,
  type Workspace,
  type WorkspaceIcon,
} from '../workspaces.types';

export interface CreateWorkspaceDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCreated?: (workspace: Workspace) => void;
}

export function CreateWorkspaceDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateWorkspaceDialogProps) {
  const { createWorkspace } = useWorkspace();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<WorkspaceIcon>(DEFAULT_WORKSPACE_ICON);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting) {
      return;
    }
    if (!nextOpen) {
      setName('');
      setIcon(DEFAULT_WORKSPACE_ICON);
      setErrorMessage(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const validation = validateWorkspaceName(name);
    if (!validation.ok) {
      setErrorMessage(validation.error);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const created = await createWorkspace(validation.name, icon);
      toast.success('Workspace berhasil dibuat', {
        description: created.name,
      });
      setName('');
      setIcon(DEFAULT_WORKSPACE_ICON);
      setErrorMessage(null);
      onOpenChange(false);
      onCreated?.(created);
    } catch (error: unknown) {
      const message =
        error instanceof ApiError && error.message.trim() !== ''
          ? error.message
          : 'Gagal membuat workspace baru. Silakan coba lagi.';
      setErrorMessage(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tambah Workspace</DialogTitle>
          <DialogDescription>
            Buat ruang kerja atau cabang baru agar data transaksi, stok, dan draf persetujuan tetap
            terpisah.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="create-workspace-name" className="text-sm font-medium text-foreground">
              Nama workspace
            </label>
            <Input
              id="create-workspace-name"
              name="workspace_name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (errorMessage !== null) {
                  setErrorMessage(null);
                }
              }}
              placeholder="Nama workspace"
              maxLength={WORKSPACE_NAME_MAX_LENGTH}
              autoComplete="off"
              autoFocus
              disabled={submitting}
              aria-invalid={errorMessage !== null}
              aria-describedby={
                errorMessage !== null
                  ? 'create-workspace-name-hint create-workspace-name-error'
                  : 'create-workspace-name-hint'
              }
              className="min-h-11 sm:min-h-9"
            />
            <span id="create-workspace-name-hint" className="text-xs text-muted-foreground">
              Maksimal {WORKSPACE_NAME_MAX_LENGTH} karakter.
            </span>
          </div>

          <WorkspaceIconPicker value={icon} onChange={setIcon} disabled={submitting} />

          {errorMessage !== null ? (
            <Alert id="create-workspace-name-error" variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => handleOpenChange(false)}
              className="min-h-11 sm:min-h-9"
            >
              Batal
            </Button>
            <Button type="submit" disabled={submitting} className="min-h-11 sm:min-h-9">
              {submitting ? 'Menyimpan...' : 'Buat Workspace'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
