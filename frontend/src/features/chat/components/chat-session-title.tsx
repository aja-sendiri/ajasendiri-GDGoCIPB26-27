import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { CheckIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface ChatSessionTitleProps {
  readonly title: string;
  readonly conversationId: string | null;
  readonly onRename?: (nextTitle: string) => Promise<void>;
  readonly compact?: boolean;
  readonly className?: string;
}

const MAX_TITLE_LENGTH = 100;

export function ChatSessionTitle({
  title,
  conversationId,
  onRename,
  compact = false,
  className,
}: ChatSessionTitleProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prevKey, setPrevKey] = useState(`${conversationId ?? ''}\0${title}`);

  const currentKey = `${conversationId ?? ''}\0${title}`;
  if (prevKey !== currentKey) {
    setPrevKey(currentKey);
    if (editing && !saving) {
      setEditing(false);
      setErrorMessage(null);
    }
  }

  const startEditing = () => {
    if (onRename === undefined || saving) {
      return;
    }
    setDraft(title);
    setErrorMessage(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    if (saving) {
      return;
    }
    setEditing(false);
    setErrorMessage(null);
  };

  const submitRename = async () => {
    if (onRename === undefined || saving) {
      return;
    }
    const trimmed = draft.trim();
    if (trimmed === '') {
      setErrorMessage('Judul tidak boleh kosong.');
      return;
    }
    if (trimmed === title) {
      setEditing(false);
      setErrorMessage(null);
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      await onRename(trimmed);
      setEditing(false);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error && err.message.trim() !== ''
          ? err.message
          : 'Gagal mengubah judul.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitRename();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
    }
  };

  if (editing && onRename !== undefined) {
    return (
      <div
        className={cn(
          compact
            ? 'absolute inset-x-0 top-0 z-30 flex h-14 items-center bg-card px-2'
            : 'relative flex min-w-0 flex-1 items-center',
        )}
      >
        <form
          onSubmit={handleFormSubmit}
          className={cn(
            'flex w-full min-w-0 items-center',
            compact ? 'gap-1.5' : 'max-w-md gap-1',
          )}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={saving}
            onClick={cancelEditing}
            aria-label="Batal ubah judul"
            className={cn(
              'shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed',
              compact ? 'size-11' : 'size-7',
            )}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            disabled={saving || draft.trim() === ''}
            aria-label="Simpan judul"
            className={cn(
              'shrink-0 cursor-pointer rounded-lg text-primary hover:bg-primary/15 hover:text-primary disabled:cursor-not-allowed',
              compact ? 'size-11' : 'size-7',
            )}
          >
            <CheckIcon className="size-4" aria-hidden="true" />
          </Button>
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={MAX_TITLE_LENGTH}
            disabled={saving}
            autoFocus
            aria-label="Ubah judul percakapan"
            className={cn(
              'min-w-0 flex-1 cursor-text disabled:cursor-not-allowed',
              compact ? 'h-10 text-base' : 'h-7 text-xs',
            )}
          />
        </form>
        {errorMessage !== null ? (
          <span
            role="alert"
            className={cn(
              'z-40 mt-1 rounded-md border border-destructive/30 bg-popover px-2.5 py-1 text-xs font-medium text-destructive shadow-sm',
              compact
                ? 'absolute top-full right-2 left-2'
                : 'absolute top-full left-0 max-w-sm',
            )}
          >
            {errorMessage}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <span
      onDoubleClick={onRename !== undefined ? startEditing : undefined}
      title={onRename !== undefined ? 'Klik dua kali untuk ubah judul' : undefined}
      className={cn(
        'inline-flex w-fit max-w-full min-w-0 shrink items-center',
        compact
          ? 'text-center text-sm font-semibold leading-snug text-foreground'
          : 'text-xs font-medium text-foreground',
        onRename !== undefined &&
          'cursor-text rounded-md px-1.5 py-0.5 transition-colors hover:bg-muted/70',
        className,
      )}
    >
      <span className="truncate">{title}</span>
    </span>
  );
}
