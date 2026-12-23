import type { ComposerValue } from '@mirayavandiepen/bricka';
import { ChatComposerPrimitive } from '@/components/custom/chat-composer-primitive';
import { cn } from '@/lib/utils';
import {
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_SLASH_COMMANDS,
} from '../utils/chat-commands';

export interface ChatComposerProps {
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

export function ChatComposer({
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
}: ChatComposerProps) {
  const showCounter = charCount >= NEAR_LIMIT_THRESHOLD;

  return (
    <div className="shrink-0 bg-background px-4 pt-2 pb-4">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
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
          onSubmitText={onSubmitText}
          onStop={onStop}
          footerStart={
            <div className="flex min-w-0 items-center gap-3 text-xs text-muted-foreground">
              <span className="truncate">
                Ketik <kbd className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">/</kbd>{' '}
                untuk perintah operasional
              </span>
              {showCounter ? (
                <span
                  className={cn(
                    'shrink-0 tabular-nums',
                    isOverLimit ? 'font-medium text-destructive' : 'text-muted-foreground',
                  )}
                >
                  {charCount}/{CHAT_MAX_MESSAGE_LENGTH}
                </span>
              ) : null}
            </div>
          }
        />
        <p className="text-center text-xs text-muted-foreground">
          Setiap perubahan data selalu disusun sebagai draf dan wajib ditinjau di halaman
          Persetujuan.
        </p>
      </div>
    </div>
  );
}
