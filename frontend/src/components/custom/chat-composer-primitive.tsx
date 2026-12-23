import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  Composer,
  ComposerAttachments,
  ComposerFooter,
  ComposerInput,
  ComposerSubmit,
  type Attachment,
  type ComposerApi,
  type ComposerMessage,
  type ComposerValue,
  type ContextItem,
  type Trigger,
} from '@mirayavandiepen/bricka';
import '@mirayavandiepen/bricka/styles.css';
import {
  ArrowUpIcon,
  PlusIcon,
  SquareIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ChatComposerCommandOption {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly template: string;
}

export interface ChatComposerPrimitiveProps {
  readonly commands: readonly ChatComposerCommandOption[];
  readonly maxLength?: number;
  readonly placeholder: string;
  readonly disabled?: boolean;
  readonly isStreaming?: boolean;
  readonly submitDisabled?: boolean;
  readonly value: ComposerValue;
  readonly onValueChange: (value: ComposerValue) => void;
  readonly attachments?: Attachment[];
  readonly onAttachmentsChange?: (attachments: Attachment[]) => void;
  readonly acceptFiles?: string;
  readonly onFiles?: (files: File[]) => void;
  readonly onSubmitText: (text: string) => void;
  readonly onStop?: () => void;
  readonly footerStart?: ReactNode;
  readonly className?: string;
  readonly inputClassName?: string;
  readonly touchFriendly?: boolean;
  readonly autoFocus?: boolean;
}

const DEFAULT_MAX_LENGTH = 4000;

export function ChatComposerPrimitive({
  commands,
  maxLength = DEFAULT_MAX_LENGTH,
  placeholder,
  disabled = false,
  isStreaming = false,
  submitDisabled = false,
  value,
  onValueChange,
  attachments,
  onAttachmentsChange,
  acceptFiles,
  onFiles,
  onSubmitText,
  onStop,
  footerStart,
  className,
  inputClassName,
  touchFriendly = false,
  autoFocus = false,
}: ChatComposerPrimitiveProps) {
  const composerRef = useRef<ComposerApi | null>(null);
  const [hasEditorLineBreak, setHasEditorLineBreak] = useState(false);

  const commandItems = useMemo<ContextItem[]>(
    () =>
      commands.map((command) => ({
        id: command.id,
        label: command.label,
        description: command.description,
        type: 'command',
        group: 'Perintah cepat',
        data: { template: command.template },
      })),
    [commands],
  );

  const triggers = useMemo<Trigger[]>(
    () => [
      {
        char: '/',
        label: 'Perintah operasional',
        items: commandItems,
        emptyMessage: 'Perintah tidak ditemukan',
        onSelect: (item, composer) => {
          const matched = commands.find((command) => command.id === item.id);
          if (matched === undefined) {
            return false;
          }
          composer.insertText(matched.template);
          return false;
        },
      },
    ],
    [commandItems, commands],
  );

  const handleSubmit = useCallback(
    (message: ComposerMessage) => {
      const trimmed = message.text.trim();
      if (trimmed === '' || trimmed.length > maxLength || isStreaming || submitDisabled) {
        return;
      }
      onSubmitText(trimmed);
      setHasEditorLineBreak(false);
    },
    [isStreaming, maxLength, onSubmitText, submitDisabled],
  );

  const handleOpenFilePicker = useCallback(() => {
    if (disabled || isStreaming) {
      return;
    }
    composerRef.current?.openFilePicker();
  }, [disabled, isStreaming]);

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const isImeActive =
      event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;
    if (isImeActive && event.key === 'Enter') {
      event.stopPropagation();
    }
  }, []);

  const handleContainerInput = useCallback((event: FormEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.classList.contains('bricka-input')) {
      return;
    }
    const hasBlockOrMultiLine =
      target.querySelectorAll('div, p').length > 0 ||
      target.querySelectorAll('br').length > 1 ||
      (target.textContent ?? '').includes('\n');
    setHasEditorLineBreak(hasBlockOrMultiLine);
  }, []);

  return (
    <div
      onInput={handleContainerInput}
      className={cn(
        'rounded-[28px] border border-border bg-card shadow-md transition-shadow dark:bg-secondary/90 dark:shadow-xl',
        disabled && 'opacity-70',
        className,
      )}
    >
      <Composer
        ref={composerRef}
        value={value}
        onValueChange={onValueChange}
        attachments={attachments}
        onAttachmentsChange={onAttachmentsChange}
        acceptFiles={acceptFiles}
        onFiles={onFiles !== undefined ? (files) => onFiles(files) : undefined}
        onSubmit={handleSubmit}
        clearOnSubmit={false}
        disabled={disabled}
        labels={{
          send: 'Kirim pesan',
          loading: 'Memuat perintah',
          noResults: 'Tidak ada perintah yang cocok',
          loadFailed: 'Gagal memuat daftar perintah',
          suggestionHint: 'Gunakan panah atas atau bawah untuk memilih perintah',
          tokenAdded: (label) => `${label} ditambahkan`,
          tokenRemoved: (label) => `${label} dihapus`,
          attachmentAdded: (name) => `${name} dilampirkan`,
          results: (count) => `${count} perintah tersedia`,
        }}
        className="flex-col! items-stretch! gap-1.5 rounded-[28px]! px-3 py-2.5 [--bricka-accent:var(--primary)] [--bricka-accent-fg:var(--primary-foreground)] [--bricka-bg:transparent] [--bricka-focus:transparent] [--bricka-hover:var(--muted)] [--bricka-selected:var(--accent)] [--bricka-shadow:none] [--bricka-token-bg:var(--accent)] [--bricka-token-fg:var(--accent-foreground)] shadow-none! [&_.bricka-field]:min-w-0 [&_.bricka-field]:flex-1 [&_.bricka-token]:font-sans! [&_.bricka-token]:text-[1em]! [&_.bricka-token-char]:text-[1em]!"
      >
        <ComposerAttachments className="px-1! pt-0.5! pb-1!" />
        <div className="flex w-full items-end gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleOpenFilePicker}
            disabled={disabled || isStreaming}
            aria-label="Unggah berkas"
            title="Unggah Excel, PDF, atau gambar"
            className={cn(
              'shrink-0 rounded-full text-muted-foreground hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/20 dark:hover:text-primary',
              touchFriendly ? 'min-h-11 min-w-11' : 'my-1 size-7',
            )}
          >
            <PlusIcon aria-hidden="true" className="size-5" />
          </Button>
          <ComposerInput
            placeholder={hasEditorLineBreak ? '' : placeholder}
            triggers={triggers}
            submitKey="enter"
            autoFocus={autoFocus}
            onKeyDown={handleKeyDown}
            aria-label={placeholder}
            className={cn(
              'min-h-9! pl-0! pr-1.5! py-2! text-left text-base leading-5! text-foreground caret-primary outline-none md:text-sm',
              inputClassName,
            )}
          />
          <ComposerFooter className="flex shrink-0 items-center gap-1.5 p-0!">
            {footerStart}
            {isStreaming && onStop !== undefined ? (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={onStop}
                aria-label="Hentikan respons"
                className={cn(
                  'shrink-0 rounded-full border border-border bg-card text-foreground shadow-2xs hover:bg-muted',
                  touchFriendly ? 'min-h-11 min-w-11' : 'my-1 size-7',
                )}
              >
                <SquareIcon className="size-3.5 fill-current" />
              </Button>
            ) : (
              <ComposerSubmit
                label="Kirim pesan"
                disabled={disabled || submitDisabled}
                className={cn(
                  'inline-flex shrink-0 items-center justify-center rounded-full bg-primary! text-primary-foreground! shadow-2xs transition-colors hover:bg-primary/90! focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed! disabled:bg-border/80! disabled:text-muted-foreground! disabled:shadow-none! dark:disabled:bg-muted! dark:disabled:text-muted-foreground!',
                  touchFriendly ? 'min-h-11 min-w-11' : 'my-1 min-w-0! size-7!',
                )}
              >
                <ArrowUpIcon className="size-4.5" />
              </ComposerSubmit>
            )}
          </ComposerFooter>
        </div>
      </Composer>
    </div>
  );
}
