import type {
  Attachment,
  AutocompleteOptions,
  ComposerValue,
  Trigger,
} from '@mirayavandiepen/bricka';
import { ChatComposerPrimitive } from '@/components/custom/chat-composer-primitive';
import { cn } from '@/lib/utils';
import type { UseChatPoliciesResult } from '../hooks/useChatPolicies';
import type { AgentMode } from '../types/schema';
import {
  CHAT_ACCEPTED_FILE_TYPES,
  CHAT_MAX_MESSAGE_LENGTH,
} from '../utils/chat-commands';
import { ChatModeSelector } from './chat-mode-selector';
import { ChatPoliciesPopover } from './chat-policies-popover';

export interface ChatComposerProps {
  readonly value: ComposerValue;
  readonly onValueChange: (value: ComposerValue) => void;
  readonly attachments: Attachment[];
  readonly onAttachmentsChange: (attachments: Attachment[]) => void;
  readonly onFiles: (files: File[]) => void;
  readonly triggers?: Trigger[];
  readonly autocomplete?: AutocompleteOptions;
  readonly duplicateWarning?: string | null;
  readonly mode: AgentMode;
  readonly onModeChange: (mode: AgentMode) => void;
  readonly policiesState: UseChatPoliciesResult;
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
  triggers,
  autocomplete,
  duplicateWarning = null,
  mode,
  onModeChange,
  policiesState,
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
    <div className="pointer-events-none shrink-0 bg-transparent px-4 pt-2 pb-3.5">
      <div className="pointer-events-auto mx-auto flex w-full max-w-3xl flex-col gap-2">
        {duplicateWarning !== null ? (
          <p role="status" className="text-xs font-medium text-amber-700 dark:text-amber-400">
            {duplicateWarning}
          </p>
        ) : null}
        {submitError !== null ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {submitError}
          </p>
        ) : null}
        <ChatComposerPrimitive
          maxLength={CHAT_MAX_MESSAGE_LENGTH}
          placeholder="@ untuk file, / untuk skills"
          disabled={disabled || isSubmitting || isCancelling}
          isStreaming={isStreaming}
          submitDisabled={isOverLimit || isSubmitting}
          value={value}
          onValueChange={onValueChange}
          attachments={attachments}
          onAttachmentsChange={onAttachmentsChange}
          acceptFiles={CHAT_ACCEPTED_FILE_TYPES}
          onFiles={onFiles}
          triggers={triggers}
          autocomplete={autocomplete}
          onSubmitText={onSubmitText}
          onStop={onStop}
          footerStart={
            <div className="flex min-w-0 items-center gap-1.5">
              <ChatModeSelector
                mode={mode}
                onModeChange={onModeChange}
                disabled={disabled || isStreaming || isSubmitting}
              />
              <ChatPoliciesPopover policiesState={policiesState} />
              {showCounter ? (
                <span
                  className={cn(
                    'text-xs tabular-nums',
                    isOverLimit ? 'font-medium text-destructive' : 'text-muted-foreground',
                  )}
                >
                  {charCount}/{CHAT_MAX_MESSAGE_LENGTH}
                </span>
              ) : null}
            </div>
          }
        />
      </div>
    </div>
  );
}
