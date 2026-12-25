import type { FormEvent, KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';
import { CornerDownLeftIcon, PencilIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { AskUserOption } from '../types/schema';

const ASK_USER_ROW_BASE_CLASS =
  'group flex h-auto min-h-11 w-full cursor-pointer justify-start gap-2.5 rounded-lg border-0 px-2 py-2 text-left font-normal whitespace-normal transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-8 sm:py-1.5';

function askUserBadgeClass(active: boolean, alignTop: boolean): string {
  return cn(
    'inline-flex size-5 shrink-0 items-center justify-center rounded text-[11px] font-medium tabular-nums transition-colors',
    alignTop ? 'mt-0.5 sm:mt-0' : '',
    active
      ? 'bg-primary/15 text-primary'
      : 'bg-muted text-muted-foreground group-hover:bg-primary/15 group-hover:text-primary',
  );
}

export function AskUserOptionRow({
  option,
  index,
  isActive,
  disabled,
  onActivate,
  onSelect,
}: {
  readonly option: AskUserOption;
  readonly index: number;
  readonly isActive: boolean;
  readonly disabled: boolean;
  readonly onActivate: (index: number) => void;
  readonly onSelect: (label: string) => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      disabled={disabled}
      onMouseEnter={() => onActivate(index)}
      onFocus={() => onActivate(index)}
      onClick={() => onSelect(option.label)}
      className={cn(
        ASK_USER_ROW_BASE_CLASS,
        'items-start sm:items-center',
        isActive
          ? 'bg-primary/10 text-foreground hover:bg-primary/10 hover:text-foreground dark:bg-primary/15 dark:hover:bg-primary/15'
          : 'hover:bg-muted/70 dark:hover:bg-muted/50',
      )}
    >
      <span aria-hidden="true" className={askUserBadgeClass(isActive, true)}>
        {index + 1}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2">
        <span className="min-w-0 break-words text-[13px] font-medium leading-snug text-foreground sm:max-w-[55%] sm:shrink-0">
          {option.label}
        </span>
        {option.description ? (
          <span className="min-w-0 text-xs leading-snug text-muted-foreground sm:truncate">
            {option.description}
          </span>
        ) : null}
      </span>
    </Button>
  );
}

export function AskUserFreeTextRow({
  isOpen,
  hasOptions,
  index,
  isActive,
  freeText,
  disabled,
  inputRef,
  triggerRef,
  onFreeTextChange,
  onInputKeyDown,
  onSubmit,
  onOpen,
  onClose,
  onActivate,
}: {
  readonly isOpen: boolean;
  readonly hasOptions: boolean;
  readonly index: number;
  readonly isActive: boolean;
  readonly freeText: string;
  readonly disabled: boolean;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly onFreeTextChange: (value: string) => void;
  readonly onInputKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  readonly onOpen: () => void;
  readonly onClose: () => void;
  readonly onActivate: (index: number) => void;
}) {
  if (isOpen) {
    return (
      <form
        onSubmit={onSubmit}
        className="flex w-full items-center gap-1.5 rounded-lg bg-muted/40 px-2 py-1 dark:bg-muted/30"
      >
        <span aria-hidden="true" className={askUserBadgeClass(true, false)}>
          {hasOptions ? (
            index + 1
          ) : (
            <PencilIcon className="size-3" aria-hidden="true" />
          )}
        </span>
        <Input
          ref={inputRef}
          value={freeText}
          onChange={(event) => onFreeTextChange(event.target.value)}
          onKeyDown={onInputKeyDown}
          autoFocus
          placeholder="Tulis jawaban Anda..."
          aria-label="Jawaban pertanyaan"
          disabled={disabled}
          className="h-11 min-w-0 flex-1 border-transparent bg-transparent px-1.5 text-base shadow-none focus-visible:border-border focus-visible:bg-background/80 focus-visible:ring-1 sm:h-7 sm:text-[13px]"
        />
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          disabled={disabled || freeText.trim() === ''}
          aria-label="Kirim jawaban"
          className="size-11 shrink-0 cursor-pointer rounded-md text-primary hover:bg-primary/10 hover:text-primary disabled:cursor-not-allowed sm:size-7"
        >
          <CornerDownLeftIcon className="size-3.5" aria-hidden="true" />
        </Button>
        {hasOptions ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            onClick={onClose}
            aria-label="Batal menulis jawaban"
            className="size-11 shrink-0 cursor-pointer rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed sm:size-7"
          >
            <XIcon className="size-3.5" aria-hidden="true" />
          </Button>
        ) : null}
      </form>
    );
  }

  return (
    <Button
      ref={triggerRef}
      type="button"
      variant="ghost"
      disabled={disabled}
      onMouseEnter={() => onActivate(index)}
      onFocus={() => onActivate(index)}
      onClick={onOpen}
      className={cn(
        ASK_USER_ROW_BASE_CLASS,
        'items-center',
        isActive
          ? 'bg-primary/10 text-foreground hover:bg-primary/10 hover:text-foreground dark:bg-primary/15 dark:hover:bg-primary/15'
          : 'hover:bg-muted/70 dark:hover:bg-muted/50',
      )}
    >
      <span aria-hidden="true" className={askUserBadgeClass(isActive, false)}>
        {index + 1}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] text-muted-foreground group-hover:text-foreground">
        <PencilIcon className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">Tulis jawaban sendiri...</span>
      </span>
    </Button>
  );
}
