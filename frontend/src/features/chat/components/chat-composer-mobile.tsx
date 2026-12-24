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

export interface ChatComposerMobileProps {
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

export function ChatComposerMobile({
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
}: ChatComposerMobileProps) {
  const showCounter = charCount >= NEAR_LIMIT_THRESHOLD;

  return (
    <div className="shrink-0 bg-transparent px-3 pt-2 pb-safe">
      <div className="flex w-full flex-col gap-1.5">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <ChatModeSelector
              mode={mode}
              onModeChange={onModeChange}
              disabled={disabled || isStreaming || isSubmitting}
            />
            <ChatPoliciesPopover policiesState={policiesState} />
          </div>
          {showCounter ? (
            <span
              className={cn(
                'shrink-0 text-xs tabular-nums',
                isOverLimit ? 'font-medium text-destructive' : 'text-muted-foreground',
              )}
            >
              {charCount}/{CHAT_MAX_MESSAGE_LENGTH}
            </span>
          ) : null}
        </div>
        {duplicateWarning !== null ? (
          <p role="status" className="px-1 text-xs font-medium text-amber-700 dark:text-amber-400">
            {duplicateWarning}
          </p>
        ) : null}
        {submitError !== null ? (
          <p role="alert" className="px-1 text-xs font-medium text-destructive">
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
          touchFriendly
          inputClassName="text-base"
        />
      </div>
    </div>
  );
}
