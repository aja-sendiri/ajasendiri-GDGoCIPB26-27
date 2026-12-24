import { useCallback, useRef } from 'react';

export interface UseChatUndoDialogOptions {
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

export interface UseChatUndoDialogResult {
  readonly handleConfirm: () => void;
  readonly handleOpenChange: (open: boolean) => void;
  readonly handleCloseAutoFocus: (event: Event) => void;
}

export function useChatUndoDialog({
  onClose,
  onConfirm,
}: UseChatUndoDialogOptions): UseChatUndoDialogResult {
  const confirmedCloseRef = useRef(false);

  const handleConfirm = useCallback(() => {
    confirmedCloseRef.current = true;
    onConfirm();
  }, [onConfirm]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        confirmedCloseRef.current = false;
        onClose();
      }
    },
    [onClose],
  );

  const handleCloseAutoFocus = useCallback((event: Event) => {
    if (!confirmedCloseRef.current) {
      return;
    }
    confirmedCloseRef.current = false;
    event.preventDefault();
    const input = document.querySelector<HTMLElement>('.bricka-input');
    input?.focus();
  }, []);

  return {
    handleConfirm,
    handleOpenChange,
    handleCloseAutoFocus,
  };
}
