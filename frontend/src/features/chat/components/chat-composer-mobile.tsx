import type { ComposerValue } from '@mirayavandiepen/bricka';
import { ChatComposerPrimitive } from '@/components/custom/chat-composer-primitive';
import { cn } from '@/lib/utils';
import {
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_SLASH_COMMANDS,
} from '../utils/chat-commands';

export interface ChatComposerMobileProps {
  readonly value: ComposerValue;
  readonly onValueChange: (value: ComposerValue) => void;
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

export function ChatComposerMobile({
  value,
  onValueChange,
  charCount,
  isOverLimit,
  isSubmitting,
  isStreaming,
  isCancelling,
  submitError,
  onSubmitText,
  onStop,
  disabled = false,
}: ChatComposerMobileProps) {
  const showCounter = charCount >= NEAR_LIMIT_THRESHOLD;

  return (
    <div className="shrink-0 border-t border-border bg-background px-3 pt-2 pb-safe">
      <div className="flex w-full flex-col gap-1.5">
        {submitError !== null ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {submitError}
          </p>
        ) : null}
        <ChatComposerPrimitive
          commands={CHAT_SLASH_COMMANDS}
          maxLength={CHAT_MAX_MESSAGE_LENGTH}
          placeholder="Tulis pesan atau /..."
          disabled={disabled || isSubmitting || isCancelling}
          isStreaming={isStreaming}
          submitDisabled={isOverLimit || isSubmitting}
          value={value}
          onValueChange={onValueChange}
          onSubmitText={onSubmitText}
          onStop={onStop}
          touchFriendly
          inputClassName="text-base"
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
            ) : (
              <span className="truncate text-xs text-muted-foreground">
                Perubahan selalu lewat Persetujuan
              </span>
            )
          }
        />
      </div>
    </div>
  );
}
