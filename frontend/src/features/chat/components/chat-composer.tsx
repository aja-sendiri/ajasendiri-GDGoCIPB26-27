import type { Attachment, ComposerValue } from '@mirayavandiepen/bricka';
import { ChatComposerPrimitive } from '@/components/custom/chat-composer-primitive';
import { cn } from '@/lib/utils';
import {
  CHAT_ACCEPTED_FILE_TYPES,
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_SLASH_COMMANDS,
} from '../utils/chat-commands';

export interface ChatComposerProps {
  readonly value: ComposerValue;
  readonly onValueChange: (value: ComposerValue) => void;
  readonly attachments: Attachment[];
  readonly onAttachmentsChange: (attachments: Attachment[]) => void;
  readonly onFiles: (files: File[]) => void;
  readonly charCount: number;
  readonly isOverLimit: boolean;
  readonly isSubmitting: boolean;
  readonly isStreaming: boolean;
  readonly isCancelling: boolean;
  readonly submitError: string | null;
  readonly onSubmitText: (text: string) => void;
  readonly onStop: () => void;
  readonly disabled?: boolean;
}

const NEAR_LIMIT_THRESHOLD = 3600;

export function ChatComposer({
  value,
  onValueChange,
  attachments,
  onAttachmentsChange,
  onFiles,
  charCount,
  isOverLimit,
  isSubmitting,
  isStreaming,
  isCancelling,
  submitError,
  onSubmitText,
  onStop,
  disabled = false,
}: ChatComposerProps) {
  const showCounter = charCount >= NEAR_LIMIT_THRESHOLD;

  return (
    <div className="shrink-0 bg-transparent px-4 pt-2 pb-3.5">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-2">
        {submitError !== null ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {submitError}
          </p>
        ) : null}
        <ChatComposerPrimitive
          commands={CHAT_SLASH_COMMANDS}
          maxLength={CHAT_MAX_MESSAGE_LENGTH}
          placeholder="Tulis pesan atau ketik / untuk perintah cepat..."
          disabled={disabled || isSubmitting || isCancelling}
          isStreaming={isStreaming}
          submitDisabled={isOverLimit || isSubmitting}
          value={value}
          onValueChange={onValueChange}
          attachments={attachments}
          onAttachmentsChange={onAttachmentsChange}
          acceptFiles={CHAT_ACCEPTED_FILE_TYPES}
          onFiles={onFiles}
          onSubmitText={onSubmitText}
          onStop={onStop}
          footerStart={
            showCounter ? (
              <span
                className={cn(
                  'text-xs tabular-nums',
                  isOverLimit ? 'font-medium text-destructive' : 'text-muted-foreground',
                )}
              >
                {charCount}/{CHAT_MAX_MESSAGE_LENGTH}
              </span>
            ) : undefined
          }
        />
      </div>
    </div>
  );
}
