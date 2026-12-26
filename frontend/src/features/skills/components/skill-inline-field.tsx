import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { CheckIcon, PencilIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface SkillInlineFieldProps {
  readonly value: string;
  readonly displayPrefix?: string;
  readonly editAriaLabel: string;
  readonly inputAriaLabel: string;
  readonly maxLength: number;
  readonly lowercase?: boolean;
  readonly disabled?: boolean;
  readonly textClassName?: string;
  readonly inputClassName?: string;
  readonly validate: (draft: string) => string | null;
  readonly onCommit: (nextValue: string) => Promise<string | null>;
  readonly onEditingChange?: (editing: boolean) => void;
}

export function SkillInlineField({
  value,
  displayPrefix,
  editAriaLabel,
  inputAriaLabel,
  maxLength,
  lowercase = false,
  disabled = false,
  textClassName,
  inputClassName,
  validate,
  onCommit,
  onEditingChange,
}: SkillInlineFieldProps) {
  const errorId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [prevValue, setPrevValue] = useState(value);

  if (prevValue !== value) {
    setPrevValue(value);
    if (!saving && !editing) {
      setDraft(value);
      setServerError(null);
    }
  }

  const normalizedDraft = lowercase ? draft.trim().toLowerCase() : draft.trim();
  const validationError = editing ? validate(normalizedDraft) : null;
  const activeError = validationError ?? serverError;
  const isBusy = saving || disabled;
  const fullEditLabel = `${editAriaLabel} ${displayPrefix ?? ''}${value}`;

  const setEditingState = (next: boolean) => {
    setEditing(next);
    onEditingChange?.(next);
  };

  const startEditing = () => {
    if (isBusy) {
      return;
    }
    setDraft(value);
    setServerError(null);
    setEditingState(true);
  };

  const cancelEditing = () => {
    if (isBusy) {
      return;
    }
    setDraft(value);
    setServerError(null);
    setEditingState(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy || validationError !== null) {
      return;
    }
    if (normalizedDraft === value) {
      setServerError(null);
      setEditingState(false);
      return;
    }
    setSaving(true);
    setServerError(null);
    const error = await onCommit(normalizedDraft);
    setSaving(false);
    if (error !== null) {
      setServerError(error);
      return;
    }
    setEditingState(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
    }
  };

  if (editing) {
    return (
      <div className="flex flex-col gap-1">
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex min-w-0 items-center gap-1"
        >
          {displayPrefix !== undefined ? (
            <span className="inline-flex h-11 shrink-0 items-center rounded-md border border-input bg-muted px-2.5 text-xs font-medium text-muted-foreground sm:h-8 sm:px-2">
              {displayPrefix}
            </span>
          ) : null}
          <Input
            value={draft}
            maxLength={maxLength}
            disabled={isBusy}
            autoFocus
            aria-label={inputAriaLabel}
            aria-invalid={activeError !== null}
            aria-describedby={activeError !== null ? errorId : undefined}
            onChange={(event) => {
              const raw = event.target.value;
              setDraft(lowercase ? raw.toLowerCase() : raw);
              setServerError(null);
            }}
            onKeyDown={handleKeyDown}
            className={cn(
              'h-11 min-w-0 flex-1 cursor-text disabled:cursor-not-allowed sm:h-8',
              inputClassName,
            )}
          />
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            disabled={isBusy || validationError !== null}
            aria-label="Simpan perubahan"
            className="size-11 shrink-0 cursor-pointer text-primary hover:bg-primary/15 hover:text-primary disabled:pointer-events-auto disabled:cursor-not-allowed sm:size-8"
          >
            <CheckIcon className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isBusy}
            aria-label="Batal ubah"
            onClick={cancelEditing}
            className="size-11 shrink-0 cursor-pointer text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-auto disabled:cursor-not-allowed sm:size-8"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        </form>
        {activeError !== null ? (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-medium text-red-800 dark:text-red-200"
          >
            {activeError}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={fullEditLabel}
      title={fullEditLabel}
      onClick={startEditing}
      className="group/field -ml-1.5 inline-flex min-h-11 w-fit max-w-full min-w-0 cursor-pointer items-center gap-1.5 self-start rounded-md px-1.5 py-1 text-left transition-colors duration-150 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none sm:min-h-8 sm:py-0.5"
    >
      <span className={cn('min-w-0 truncate', textClassName)}>
        {displayPrefix ?? ''}
        {value}
      </span>
      <PencilIcon
        aria-hidden="true"
        className="size-3.5 shrink-0 text-muted-foreground opacity-65 transition-opacity duration-150 group-hover/field:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/field:opacity-100 [@media(hover:hover)]:group-focus-visible/field:opacity-100"
      />
    </button>
  );
}
