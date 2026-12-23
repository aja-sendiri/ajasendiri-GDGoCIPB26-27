import { useCallback, useMemo, useRef, useState } from 'react';
import { getText, type ComposerValue } from '@mirayavandiepen/bricka';
import { CHAT_MAX_MESSAGE_LENGTH } from '../utils/chat-commands';

export interface UseChatComposerOptions {
  readonly isStreaming: boolean;
  readonly onSendMessage: (content: string, idempotencyKey: string) => Promise<void>;
}

export interface UseChatComposerResult {
  readonly value: ComposerValue;
  readonly setValue: (next: ComposerValue) => void;
  readonly plainText: string;
  readonly charCount: number;
  readonly isOverLimit: boolean;
  readonly isSubmitting: boolean;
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
}: UseChatComposerOptions): UseChatComposerResult {
  const [value, setValue] = useState<ComposerValue>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const pendingLockRef = useRef(false);

  const plainText = useMemo(() => getText(value), [value]);
  const charCount = plainText.trim().length;
  const isOverLimit = charCount > CHAT_MAX_MESSAGE_LENGTH;

  const submitText = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (trimmed === '' || trimmed.length > CHAT_MAX_MESSAGE_LENGTH) {
        return;
      }
      if (isStreaming || pendingLockRef.current) {
        return;
      }
      pendingLockRef.current = true;
      setIsSubmitting(true);
      setSubmitError(null);
      try {
        await onSendMessage(trimmed, createIdempotencyKey());
        setValue([]);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Gagal mengirim pesan. Coba lagi.';
        setSubmitError(message);
      } finally {
        pendingLockRef.current = false;
        setIsSubmitting(false);
      }
    },
    [isStreaming, onSendMessage],
  );

  const clearError = useCallback(() => {
    setSubmitError(null);
  }, []);

  const resetComposer = useCallback(() => {
    setValue([]);
    setSubmitError(null);
  }, []);

  return {
    value,
    setValue,
    plainText,
    charCount,
    isOverLimit,
    isSubmitting,
    submitError,
    submitText,
    clearError,
    resetComposer,
  };
}
