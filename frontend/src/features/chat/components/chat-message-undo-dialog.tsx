import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useChatUndoDialog } from '../hooks/useChatUndoDialog';
import type { ChatMessageResource } from '../types/schema';

export interface ChatMessageUndoDialogProps {
  readonly target: ChatMessageResource | null;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

export function ChatMessageUndoDialog({
  target,
  onClose,
  onConfirm,
}: ChatMessageUndoDialogProps) {
  const { handleConfirm, handleOpenChange, handleCloseAutoFocus } =
    useChatUndoDialog({ onClose, onConfirm });

  return (
    <Dialog open={target !== null} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-sm gap-4 p-5"
        onCloseAutoFocus={handleCloseAutoFocus}
      >
        <DialogHeader className="gap-2 pr-6">
          <DialogTitle>
            Konfirmasi <span className="italic">Undo</span>
          </DialogTitle>
          <DialogDescription>
            Pesan ini beserta balasan setelahnya akan dihapus, lalu isi pesan
            dikembalikan ke kolom tulis.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            autoFocus
            onClick={onClose}
            className="min-h-11 cursor-pointer rounded-full px-4 sm:min-h-9"
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={handleConfirm}
            className="min-h-11 cursor-pointer rounded-full px-4 sm:min-h-9"
          >
            Konfirmasi
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
