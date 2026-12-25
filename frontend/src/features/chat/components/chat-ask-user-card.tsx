import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ChevronDownIcon, SkipForwardIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { AskUserPayload } from '../types/schema';
import { AskUserFreeTextRow, AskUserOptionRow } from './chat-ask-user-rows';
import {
  clampAskUserActiveIndex,
  isEditableElement,
  isInsideOverlayContainer,
  isInteractiveControl,
  resolveAskUserShortcutAction,
  runGuardedAskUserSubmit,
} from './chat-ask-user-shortcuts';

export interface ChatAskUserCardProps {
  readonly askUser: AskUserPayload;
  readonly askUserKey?: string | null;
  readonly disabled?: boolean;
  readonly onAnswer: (answer: string) => Promise<void>;
  readonly onDismiss?: () => void | Promise<void>;
  readonly onSkip?: () => Promise<void>;
}

const HEADER_ICON_BTN_CLASS =
  'size-11 cursor-pointer rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed sm:size-7';
const MOTION_CURVE_CLASS = 'duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';

function buildAskUserKey(askUser: AskUserPayload, explicitKey?: string | null): string {
  if (explicitKey !== null && explicitKey !== undefined && explicitKey !== '') {
    return explicitKey;
  }
  return `${askUser.question}::${askUser.options.map((o) => o.label).join('|')}::${String(askUser.allow_free_text)}`;
}

export function ChatAskUserCard({
  askUser,
  askUserKey: explicitKey,
  disabled = false,
  onAnswer,
  onDismiss,
  onSkip,
}: ChatAskUserCardProps) {
  const allowFreeText = askUser.allow_free_text !== false;
  const hasOptions = askUser.options.length > 0;
  const askUserKey = buildAskUserKey(askUser, explicitKey);
  const [prevKey, setPrevKey] = useState(askUserKey);
  const [freeText, setFreeText] = useState('');
  const [isFreeTextOpen, setIsFreeTextOpen] = useState(!hasOptions && allowFreeText);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const freeTextTriggerRef = useRef<HTMLButtonElement | null>(null);
  const submittingRef = useRef(false);

  if (prevKey !== askUserKey) {
    setPrevKey(askUserKey);
    setFreeText('');
    setIsFreeTextOpen(!hasOptions && allowFreeText);
    setIsCollapsed(false);
    setActiveIndex(0);
    setErrorMessage(null);
  }

  const isBusy = disabled || submitting;
  const freeTextIndex = askUser.options.length;
  const totalItems = askUser.options.length + (allowFreeText ? 1 : 0);
  const safeActiveIndex = clampAskUserActiveIndex(activeIndex, totalItems);

  const runAction = useCallback(
    async (
      action: () => Promise<void>,
      fallbackError: string,
      afterSuccess?: () => void,
    ) => {
      await runGuardedAskUserSubmit(submittingRef, disabled, async () => {
        setSubmitting(true);
        setErrorMessage(null);
        try {
          await action();
          afterSuccess?.();
        } catch (err: unknown) {
          setErrorMessage(
            err instanceof Error && err.message.trim() !== '' ? err.message : fallbackError,
          );
        } finally {
          setSubmitting(false);
        }
      });
    },
    [disabled],
  );

  const submitAnswer = useCallback(
    async (value: string, clearFreeText: boolean) =>
      runAction(
        () => onAnswer(value),
        'Gagal mengirim jawaban. Silakan coba lagi.',
        clearFreeText ? () => setFreeText('') : undefined,
      ),
    [onAnswer, runAction],
  );

  const handleSkip = useCallback(async () => {
    if (onSkip === undefined) return;
    await runAction(onSkip, 'Gagal melewati pertanyaan. Silakan coba lagi.');
  }, [onSkip, runAction]);

  const handleDismiss = useCallback(async () => {
    if (onDismiss === undefined) return;
    await runAction(async () => {
      await onDismiss();
    }, 'Gagal menutup pertanyaan. Silakan coba lagi.');
  }, [onDismiss, runAction]);

  const openFreeText = useCallback(() => {
    if (!allowFreeText || isBusy || isCollapsed) return;
    setActiveIndex(freeTextIndex);
    setIsFreeTextOpen(true);
  }, [allowFreeText, freeTextIndex, isBusy, isCollapsed]);

  const closeFreeText = useCallback(() => {
    if (!hasOptions) return;
    setIsFreeTextOpen(false);
    setFreeText('');
    setErrorMessage(null);
    requestAnimationFrame(() => {
      freeTextTriggerRef.current?.focus();
    });
  }, [hasOptions]);

  useEffect(() => {
    if (isFreeTextOpen && !isCollapsed) inputRef.current?.focus();
  }, [isCollapsed, isFreeTextOpen]);

  useEffect(() => {
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.key === 'Process') {
        return;
      }
      const action = resolveAskUserShortcutAction({
        key: event.key,
        optionCount: askUser.options.length,
        allowFreeText,
        isFreeTextOpen,
        isCollapsed,
        isBusy,
        activeIndex: safeActiveIndex,
        isEditableTarget: isEditableElement(event.target),
        isInteractiveTarget: isInteractiveControl(event.target),
        isInOverlayTarget: isInsideOverlayContainer(event.target),
        hasModifier: event.metaKey || event.ctrlKey || event.altKey || event.shiftKey,
        isComposing: event.isComposing,
        defaultPrevented: event.defaultPrevented,
      });
      if (action.type === 'ignore') return;
      if (action.type === 'submit_option') {
        const option = askUser.options[action.index];
        if (option !== undefined) {
          event.preventDefault();
          void submitAnswer(option.label, false);
        }
        return;
      }
      if (action.type === 'open_free_text') {
        event.preventDefault();
        openFreeText();
        return;
      }
      if (action.type === 'close_free_text') {
        event.preventDefault();
        event.stopPropagation();
        closeFreeText();
        return;
      }
      if (action.type === 'move_highlight') {
        event.preventDefault();
        setActiveIndex(action.nextIndex);
        return;
      }
      if (action.type === 'activate_highlight') {
        event.preventDefault();
        if (safeActiveIndex < askUser.options.length) {
          const option = askUser.options[safeActiveIndex];
          if (option !== undefined) void submitAnswer(option.label, false);
        } else if (allowFreeText) {
          openFreeText();
        }
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [allowFreeText, askUser.options, closeFreeText, isBusy, isCollapsed, isFreeTextOpen, openFreeText, safeActiveIndex, submitAnswer]);

  const handleSubmitText = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = freeText.trim();
    if (trimmed !== '') void submitAnswer(trimmed, true);
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && hasOptions) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopPropagation();
      closeFreeText();
    }
  };

  return (
    <div
      ref={cardRef}
      role="region"
      tabIndex={-1}
      aria-label="Pertanyaan lanjutan dari Artha"
      className={cn(
        'flex w-full flex-col rounded-xl border border-border bg-card/95 px-3 shadow-xs outline-none backdrop-blur-xs transition-[gap,padding]',
        MOTION_CURVE_CLASS,
        isCollapsed ? 'gap-0 py-1.5' : 'gap-2 py-2.5',
      )}
    >
      <div className="flex min-w-0 items-center justify-between gap-2 px-0.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <p className={cn('min-w-0 text-[13px] font-medium leading-snug text-foreground', isCollapsed && 'truncate')}>
            {askUser.question}
          </p>
          {hasOptions ? (
            <span
              aria-hidden={!isCollapsed}
              className={cn(
                'shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground transition-opacity',
                MOTION_CURVE_CLASS,
                isCollapsed ? 'opacity-100' : 'pointer-events-none opacity-0',
              )}
            >
              {askUser.options.length} opsi
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? 'Tampilkan opsi pertanyaan' : 'Sembunyikan opsi pertanyaan'}
            title={isCollapsed ? 'Tampilkan opsi' : 'Sembunyikan opsi'}
            onClick={() => setIsCollapsed((prev) => !prev)}
            className={HEADER_ICON_BTN_CLASS}
          >
            <ChevronDownIcon className={cn('size-4 transition-transform', MOTION_CURVE_CLASS, isCollapsed ? 'rotate-180' : 'rotate-0')} aria-hidden="true" />
          </Button>
          {onDismiss !== undefined ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isBusy}
              aria-label="Tutup pertanyaan"
              title="Tutup pertanyaan"
              onClick={() => void handleDismiss()}
              className={HEADER_ICON_BTN_CLASS}
            >
              <XIcon className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      <div className={cn('grid transition-[grid-template-rows,opacity]', MOTION_CURVE_CLASS, isCollapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100')}>
        <div
          aria-hidden={isCollapsed}
          inert={isCollapsed}
          className="flex min-h-0 flex-col gap-2 overflow-hidden"
        >
          {askUser.context ? (
            <p className="line-clamp-2 px-0.5 text-xs leading-snug text-muted-foreground">
              {askUser.context}
            </p>
          ) : null}

          {errorMessage !== null ? (
            <p role="alert" className="px-0.5 text-xs font-medium text-destructive">
              {errorMessage}
            </p>
          ) : null}

          <div className="flex w-full flex-col gap-0.5">
            {askUser.options.map((option, index) => (
              <AskUserOptionRow
                key={option.label}
                option={option}
                index={index}
                isActive={!isFreeTextOpen && safeActiveIndex === index}
                disabled={isBusy}
                onActivate={setActiveIndex}
                onSelect={(label) => void submitAnswer(label, false)}
              />
            ))}

            {allowFreeText ? (
              <AskUserFreeTextRow
                isOpen={isFreeTextOpen}
                hasOptions={hasOptions}
                index={freeTextIndex}
                isActive={safeActiveIndex === freeTextIndex}
                freeText={freeText}
                disabled={isBusy}
                inputRef={inputRef}
                triggerRef={freeTextTriggerRef}
                onFreeTextChange={setFreeText}
                onInputKeyDown={handleInputKeyDown}
                onSubmit={handleSubmitText}
                onOpen={openFreeText}
                onClose={closeFreeText}
                onActivate={setActiveIndex}
              />
            ) : null}
          </div>

          {onSkip !== undefined ? (
            <div className="flex items-center justify-end border-t border-border/60 pt-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() => void handleSkip()}
                className="min-h-11 cursor-pointer gap-1.5 px-2.5 text-xs text-muted-foreground hover:bg-muted/70 hover:text-foreground disabled:cursor-not-allowed sm:h-7 sm:min-h-7"
              >
                <SkipForwardIcon className="size-3.5" aria-hidden="true" />
                Lewati
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
