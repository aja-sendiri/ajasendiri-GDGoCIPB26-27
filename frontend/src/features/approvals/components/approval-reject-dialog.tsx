import { useState } from 'react';
import { AlertCircleIcon, Loader2Icon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { resolveShouldClearRejectReason } from '@/features/approvals/hooks/approval-actions';

export const MAX_REJECTION_REASON_LENGTH = 500;

export interface ApprovalRejectDialogProps {
  readonly open: boolean;
  readonly draftTitle: string;
  readonly errorMessage?: string | null;
  readonly isSubmitting?: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onConfirm: (reason: string) => Promise<boolean> | boolean;
}

export function ApprovalRejectDialog({
  open,
  draftTitle,
  errorMessage = null,
  isSubmitting = false,
  onOpenChange,
  onConfirm,
}: ApprovalRejectDialogProps) {
  const [reason, setReason] = useState('');

  function handleOpenChange(nextOpen: boolean): void {
    if (isSubmitting && !nextOpen) {
      return;
    }
    if (!nextOpen) {
      setReason('');
    }
    onOpenChange(nextOpen);
  }

  async function handleSubmit(): Promise<void> {
    const trimmed = reason.trim();
    const succeeded = await onConfirm(trimmed);
    if (resolveShouldClearRejectReason(succeeded)) {
      setReason('');
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tolak usulan aksi</AlertDialogTitle>
          <AlertDialogDescription>
            {draftTitle !== ''
              ? `Aksi "${draftTitle}" akan ditolak dan tidak dijalankan oleh sistem.`
              : 'Usulan ini akan ditolak dan tidak dijalankan oleh sistem.'}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {errorMessage !== null && errorMessage.trim() !== '' && (
          <Alert variant="destructive" role="alert">
            <AlertCircleIcon />
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-2">
          <label
            htmlFor="approval-rejection-reason"
            className="text-sm font-medium text-foreground"
          >
            Alasan penolakan (disarankan)
          </label>
          <Textarea
            id="approval-rejection-reason"
            value={reason}
            onChange={(event) =>
              setReason(event.target.value.slice(0, MAX_REJECTION_REASON_LENGTH))
            }
            maxLength={MAX_REJECTION_REASON_LENGTH}
            disabled={isSubmitting}
            placeholder="Contoh: Harga beli tidak sesuai kesepakatan terbaru dengan pemasok."
            rows={3}
          />
          <div className="flex justify-end">
            <span className="text-xs text-muted-foreground tabular-nums">
              {reason.length}/{MAX_REJECTION_REASON_LENGTH}
            </span>
          </div>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel
            disabled={isSubmitting}
            className="min-h-11 cursor-pointer sm:min-h-9"
          >
            Batal
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={isSubmitting}
            onClick={() => {
              void handleSubmit();
            }}
            className="min-h-11 cursor-pointer sm:min-h-9"
          >
            {isSubmitting && <Loader2Icon data-icon="inline-start" className="animate-spin" />}
            Tolak Draf
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
