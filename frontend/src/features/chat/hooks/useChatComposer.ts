import { useCallback, useMemo, useRef, useState } from 'react';
import { getText, type Attachment, type ComposerValue } from '@mirayavandiepen/bricka';
import type { ContextCreateResource } from '../types/schema';
import {
  CHAT_MAX_MESSAGE_LENGTH,
  validateChatUploadFile,
} from '../utils/chat-commands';

export interface UseChatComposerOptions {
  readonly isStreaming: boolean;
  readonly onSendMessage: (content: string, idempotencyKey: string) => Promise<void>;
  readonly onUploadFile?: (file: File) => Promise<ContextCreateResource>;
}

export interface UseChatComposerResult {
  readonly value: ComposerValue;
  readonly setValue: (next: ComposerValue) => void;
  readonly attachments: Attachment[];
  readonly setAttachments: (next: Attachment[]) => void;
  readonly handleFiles: (files: File[]) => void;
  readonly plainText: string;
  readonly charCount: number;
  readonly isOverLimit: boolean;
  readonly isSubmitting: boolean;
  readonly isUploadingFiles: boolean;
  readonly submitError: string | null;
  readonly submitText: (rawText: string) => Promise<void>;
  readonly clearError: () => void;
  readonly resetComposer: () => void;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useChatComposer({
  isStreaming,
  onSendMessage,
  onUploadFile,
}: UseChatComposerOptions): UseChatComposerResult {
  const [value, setValue] = useState<ComposerValue>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const pendingLockRef = useRef(false);

  const plainText = useMemo(() => getText(value), [value]);
  const charCount = plainText.trim().length;
  const isOverLimit = charCount > CHAT_MAX_MESSAGE_LENGTH;
  const isUploadingFiles = useMemo(
    () => attachments.some((item) => item.status === 'uploading'),
    [attachments],
  );

  const handleFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0 || onUploadFile === undefined) {
        return;
      }
      setSubmitError(null);

      for (const file of files) {
        const validationError = validateChatUploadFile(file);
        if (validationError !== null) {
          setSubmitError(validationError);
          continue;
        }

        const attachmentId = createIdempotencyKey();
        const nextAttachment: Attachment = {
          id: attachmentId,
          name: file.name,
          mimeType: file.type || undefined,
          file,
          status: 'uploading',
        };
        setAttachments((prev) => [...prev, nextAttachment]);

        void onUploadFile(file)
          .then((result) => {
            setAttachments((prev) =>
              prev.map((item) =>
                item.id === attachmentId
                  ? { ...item, status: 'ready', data: result.item }
                  : item,
              ),
            );
          })
          .catch((err: unknown) => {
            const message =
              err instanceof Error ? err.message : `Gagal mengunggah "${file.name}".`;
            setSubmitError(message);
            setAttachments((prev) =>
              prev.map((item) =>
                item.id === attachmentId
                  ? { ...item, status: 'error', error: message }
                  : item,
              ),
            );
          });
      }
    },
    [onUploadFile],
  );

  const submitText = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (trimmed === '' || trimmed.length > CHAT_MAX_MESSAGE_LENGTH) {
        return;
      }
      if (isStreaming || isUploadingFiles || pendingLockRef.current) {
        return;
      }
      pendingLockRef.current = true;
      setIsSubmitting(true);
      setSubmitError(null);
      try {
        await onSendMessage(trimmed, createIdempotencyKey());
        setValue([]);
        setAttachments([]);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Gagal mengirim pesan. Coba lagi.';
        setSubmitError(message);
      } finally {
        pendingLockRef.current = false;
        setIsSubmitting(false);
      }
    },
    [isStreaming, isUploadingFiles, onSendMessage],
  );

  const clearError = useCallback(() => {
    setSubmitError(null);
  }, []);

  const resetComposer = useCallback(() => {
    setValue([]);
    setAttachments([]);
    setSubmitError(null);
  }, []);

  return {
    value,
    setValue,
    attachments,
    setAttachments,
    handleFiles,
    plainText,
    charCount,
    isOverLimit,
    isSubmitting,
    isUploadingFiles,
    submitError,
    submitText,
    clearError,
    resetComposer,
  };
}
