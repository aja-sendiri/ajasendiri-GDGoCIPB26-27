import { useCallback, useMemo, useRef, useState } from 'react';
import { getText, type Attachment, type ComposerValue } from '@mirayavandiepen/bricka';
import {
  contextCreateResourceSchema,
  type AttachedContextFile,
  type ContextCreateResource,
} from '../types/schema';
import {
  CHAT_MAX_ATTACHMENTS,
  CHAT_MAX_MESSAGE_LENGTH,
  validateChatUploadFile,
} from '../utils/chat-commands';
import {
  extractMentionedContextFiles,
  extractSkillIdsFromValue,
  mergeUniqueContextFiles,
} from '../utils/chat-composer-triggers';

export interface UseChatComposerOptions {
  readonly isStreaming: boolean;
  readonly onSendMessage: (
    content: string,
    idempotencyKey: string,
    contextFiles: readonly AttachedContextFile[],
    skillIds?: readonly string[],
  ) => Promise<void>;
  readonly onUploadFile?: (file: File) => Promise<ContextCreateResource>;
}

export interface UseChatComposerResult {
  readonly value: ComposerValue;
  readonly setValue: (next: ComposerValue) => void;
  readonly attachments: Attachment[];
  readonly setAttachments: (next: Attachment[]) => void;
  readonly handleFiles: (files: File[]) => void;
  readonly duplicateWarning: string | null;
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

function extractAttachedContextFiles(
  attachments: readonly Attachment[],
): AttachedContextFile[] {
  const files: AttachedContextFile[] = [];
  for (const attachment of attachments) {
    if (attachment.status !== 'ready') {
      continue;
    }
    const parsed = contextCreateResourceSchema.safeParse(attachment.data);
    if (!parsed.success) {
      continue;
    }
    const item = parsed.data.item;
    files.push({
      id: item.id,
      file_name: item.file_name,
      mime_type: item.mime_type,
      source_type: item.source_type,
      size_bytes: item.file_size,
    });
  }
  return files;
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
  const duplicateWarning = useMemo(() => {
    for (const attachment of attachments) {
      const parsed = contextCreateResourceSchema.safeParse(attachment.data);
      if (parsed.success && parsed.data.is_duplicate && parsed.data.duplicate_warning) {
        return parsed.data.duplicate_warning;
      }
    }
    return null;
  }, [attachments]);

  const handleFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0 || onUploadFile === undefined) {
        return;
      }
      setSubmitError(null);

      const remainingSlots = Math.max(0, CHAT_MAX_ATTACHMENTS - attachments.length);
      if (remainingSlots === 0) {
        setSubmitError(`Maksimal ${CHAT_MAX_ATTACHMENTS} berkas lampiran per pesan.`);
        return;
      }

      for (const file of files.slice(0, remainingSlots)) {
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
                  ? { ...item, status: 'ready', data: result }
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
    [attachments.length, onUploadFile],
  );

  const submitText = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      const skillIds = extractSkillIdsFromValue(value);
      if ((trimmed === '' && skillIds.length === 0) || trimmed.length > CHAT_MAX_MESSAGE_LENGTH) {
        return;
      }
      if (isStreaming || isUploadingFiles || pendingLockRef.current) {
        return;
      }
      pendingLockRef.current = true;
      setIsSubmitting(true);
      setSubmitError(null);
      const uploadedFiles = extractAttachedContextFiles(attachments);
      const mentionedFiles = extractMentionedContextFiles(value);
      const contextFiles = mergeUniqueContextFiles(uploadedFiles, mentionedFiles);
      try {
        await onSendMessage(trimmed, createIdempotencyKey(), contextFiles, skillIds);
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
    [attachments, isStreaming, isUploadingFiles, onSendMessage, value],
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
    duplicateWarning,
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
