import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import type { ConversationResource } from '../types/schema';
import { getConversationDisplayTitle } from '../utils/chat-formatters';

export interface ChatConversationDeleteDialogProps {
  readonly target: ConversationResource | null;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

export function ChatConversationDeleteDialog({
  target,
  onClose,
  onConfirm,
}: ChatConversationDeleteDialogProps) {
  const title = target !== null ? getConversationDisplayTitle(target) : '';

  return (
    <ConfirmActionDialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title="Hapus percakapan?"
      description={`Percakapan "${title}" akan dihapus dari riwayat chat ini.`}
      confirmLabel="Hapus"
      variant="destructive"
      onConfirm={onConfirm}
    />
  );
}
