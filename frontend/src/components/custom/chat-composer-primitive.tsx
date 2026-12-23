import { useCallback, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';
import {
  Composer,
  ComposerFooter,
  ComposerInput,
  ComposerSubmit,
  type ComposerApi,
  type ComposerMessage,
  type ComposerValue,
  type ContextItem,
  type Trigger,
} from '@mirayavandiepen/bricka';
import '@mirayavandiepen/bricka/styles.css';
import { ArrowUpIcon, SquareIcon } from 'lucide-react';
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
  onSubmitText,
  onStop,
  footerStart,
  className,
  inputClassName,
  touchFriendly = false,
  autoFocus = false,
}: ChatComposerPrimitiveProps) {
  const composerRef = useRef<ComposerApi | null>(null);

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
    },
    [isStreaming, maxLength, onSubmitText, submitDisabled],
  );

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const isImeActive =
      event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;
    if (isImeActive && event.key === 'Enter') {
      event.stopPropagation();
    }
  }, []);

  return (
    <Composer
      ref={composerRef}
      value={value}
      onValueChange={onValueChange}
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
        results: (count) => `${count} perintah tersedia`,
      }}
      className={cn(
        'border border-border bg-card shadow-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25',
        className,
      )}
    >
      <ComposerInput
        placeholder={placeholder}
        triggers={triggers}
        submitKey="enter"
        autoFocus={autoFocus}
        onKeyDown={handleKeyDown}
        aria-label={placeholder}
        className={cn(
          'min-h-12 px-4 pt-3 pb-2 text-base text-foreground outline-none md:text-sm',
          inputClassName,
        )}
      />
      <ComposerFooter className="flex items-center justify-between gap-2 px-3 pb-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">{footerStart}</div>
        {isStreaming && onStop !== undefined ? (
          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={onStop}
            aria-label="Hentikan respons"
            className={cn(
              'shrink-0 rounded-full border border-border',
              touchFriendly ? 'min-h-11 min-w-11' : 'size-9',
            )}
          >
            <SquareIcon className="size-3.5 fill-current" />
          </Button>
        ) : (
          <ComposerSubmit
            label="Kirim pesan"
            disabled={disabled || submitDisabled}
            className={cn(
              'inline-flex shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40',
              touchFriendly ? 'min-h-11 min-w-11' : 'size-9',
            )}
          >
            <ArrowUpIcon className="size-4" />
          </ComposerSubmit>
        )}
      </ComposerFooter>
    </Composer>
  );
}
