import {
  useCallback,
  useEffect,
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
  type AutocompleteOptions,
  type AutocompleteSource,
  type ComposerApi,
  type ComposerMessage,
  type ComposerValue,
  type Trigger,
} from '@mirayavandiepen/bricka';
import '@mirayavandiepen/bricka/styles.css';
import {
  ArrowUpIcon,
  FileTextIcon,
  ImageIcon,
  PlusIcon,
  SquareIcon,
  XIcon,
} from 'lucide-react';
import { AnimatedComposerMenu } from '@/components/custom/chat-composer-menu';
import { Button } from '@/components/ui/button';
import {
  formatFileSize,
  formatFriendlyFileType,
} from '@/features/chat/utils/chat-commands';
import { cn } from '@/lib/utils';

export interface ChatComposerPrimitiveProps {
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
  readonly triggers?: Trigger[];
  readonly autocomplete?: AutocompleteSource | AutocompleteOptions;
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
  triggers,
  autocomplete,
  onSubmitText,
  onStop,
  footerStart,
  className,
  inputClassName,
  touchFriendly = false,
  autoFocus = false,
}: ChatComposerPrimitiveProps) {
  const composerRef = useRef<ComposerApi | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [hasEditorLineBreak, setHasEditorLineBreak] = useState(false);
  const [ghostState, setGhostState] = useState<{
    readonly visible: boolean;
    readonly hasAlternatives: boolean;
  }>({ visible: false, hasAlternatives: false });

  useEffect(() => {
    const node = rootRef.current;
    if (node === null || typeof MutationObserver === 'undefined') {
      return;
    }
    const syncGhostState = () => {
      const hasGhostText = node.querySelector('.bricka-ghost-text') !== null;
      const hasAlternatives = node.querySelector('.bricka-ghost-count') !== null;
      setGhostState((prev) =>
        prev.visible === hasGhostText && prev.hasAlternatives === hasAlternatives
          ? prev
          : { visible: hasGhostText, hasAlternatives },
      );
    };
    const observer = new MutationObserver(syncGhostState);
    observer.observe(node, { childList: true, subtree: true });
    syncGhostState();
    return () => {
      observer.disconnect();
    };
  }, []);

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
    <div ref={rootRef} className="relative min-w-0">
      <div
        aria-hidden={!ghostState.visible}
        className={cn(
          'pointer-events-none flex justify-end px-2 pb-1.5 transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none',
          ghostState.visible
            ? 'translate-y-0 opacity-100'
            : 'h-0 overflow-hidden pb-0 translate-y-1 opacity-0',
        )}
      >
        <div className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border border-border/80 bg-popover/95 px-2 py-0.5 text-[11px] text-muted-foreground shadow-xs backdrop-blur-xs">
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-sans text-[10px] font-medium text-foreground">
              Tab
            </kbd>
            <span>terima</span>
          </span>
          {ghostState.hasAlternatives ? (
            <span className="hidden items-center gap-1 sm:inline-flex">
              <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-sans text-[10px] font-medium text-foreground">
                Shift + Tab
              </kbd>
              <span>lainnya</span>
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-sans text-[10px] font-medium text-foreground">
              Esc
            </kbd>
            <span>tutup</span>
          </span>
        </div>
      </div>

      <Composer
        ref={composerRef}
        value={value}
        onValueChange={onValueChange}
        attachments={attachments}
        onAttachmentsChange={onAttachmentsChange}
        acceptFiles={acceptFiles}
        onFiles={onFiles !== undefined ? (files) => onFiles(files) : undefined}
        onSubmit={handleSubmit}
        onInput={handleContainerInput}
        clearOnSubmit={false}
        disabled={disabled}
        labels={{
          send: 'Kirim pesan',
          attach: 'Unggah berkas',
          attachmentAdded: (name) => `${name} dilampirkan`,
          noResults: 'Tidak ada hasil yang cocok.',
          loading: 'Memuat...',
        }}
        className={cn(
          'min-w-0 rounded-[20px]! px-1! pt-1! pb-0.5!',
          disabled && 'opacity-70',
          className,
        )}
      >
        <ComposerAttachments
          className="px-2.5! pt-1.5! pb-0.5!"
          renderAttachment={(attachment, { remove }) => {
            const isImage =
              attachment.previewUrl !== undefined ||
              (attachment.mimeType ?? '').toLowerCase().startsWith('image/');
            const typeLabel = formatFriendlyFileType(attachment.name, attachment.mimeType);
            const sizeLabel = formatFileSize(attachment.size);
            const detailText =
              attachment.status === 'error'
                ? attachment.error ?? 'Gagal diunggah'
                : attachment.status === 'uploading'
                  ? `${typeLabel} · Mengunggah...`
                  : sizeLabel !== ''
                    ? `${typeLabel} · ${sizeLabel}`
                    : typeLabel;
            return (
              <div className="flex w-full min-w-0 items-center gap-2">
                <div className="bricka-attachment-preview">
                  {attachment.previewUrl !== undefined ? (
                    <img src={attachment.previewUrl} alt={attachment.name} />
                  ) : isImage ? (
                    <ImageIcon className="size-4" aria-hidden="true" />
                  ) : (
                    <FileTextIcon className="size-4" aria-hidden="true" />
                  )}
                </div>
                <div className="bricka-attachment-body min-w-0 flex-1">
                  <span className="bricka-attachment-name">{attachment.name}</span>
                  <span className="bricka-attachment-detail">{detailText}</span>
                </div>
                <button
                  type="button"
                  onClick={remove}
                  aria-label={`Hapus ${attachment.name}`}
                  className="bricka-attachment-remove shrink-0"
                >
                  <XIcon className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          }}
        />
        <ComposerInput
          placeholder={hasEditorLineBreak ? '' : placeholder}
          triggers={triggers}
          autocomplete={autocomplete}
          menu={<AnimatedComposerMenu />}
          submitKey="enter"
          autoFocus={autoFocus}
          onKeyDown={handleKeyDown}
          aria-label={placeholder}
          className={cn(
            'min-h-11! px-3! py-2.5! text-left text-base leading-5! text-foreground caret-primary outline-none md:text-sm',
            inputClassName,
          )}
        />
        <ComposerFooter className="flex w-full items-center justify-between gap-2 px-2! pt-1! pb-1.5!">
          <div className="flex min-w-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleOpenFilePicker}
              disabled={disabled || isStreaming}
              aria-label="Unggah berkas"
              title="Unggah Excel, PDF, atau gambar"
              className={cn(
                'shrink-0 cursor-pointer rounded-full border border-transparent bg-transparent text-muted-foreground transition-[border-color,background-color,color] duration-200 ease-in-out motion-reduce:transition-none hover:border-border hover:bg-muted/50 hover:text-foreground disabled:cursor-not-allowed',
                touchFriendly ? 'min-h-11 min-w-11' : 'size-8',
              )}
            >
              <PlusIcon aria-hidden="true" className="size-4" />
            </Button>
            {footerStart !== undefined ? (
              <>
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-4 w-px shrink-0 bg-border"
                />
                {footerStart}
              </>
            ) : null}
          </div>
          {isStreaming && onStop !== undefined ? (
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={onStop}
              aria-label="Hentikan respons"
              className={cn(
                'shrink-0 cursor-pointer rounded-full border border-border bg-card text-foreground shadow-2xs transition-[background-color,color,border-color] duration-200 ease-in-out motion-reduce:transition-none hover:bg-muted',
                touchFriendly ? 'min-h-11 min-w-11' : 'size-8',
              )}
            >
              <SquareIcon className="size-3.5 fill-current" />
            </Button>
          ) : (
            <ComposerSubmit
              label="Kirim pesan"
              disabled={disabled || submitDisabled ? true : undefined}
              className={cn(
                'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                touchFriendly ? 'size-11! min-h-11! min-w-11!' : 'size-8! min-w-0!',
              )}
            >
              <ArrowUpIcon className="size-4" aria-hidden="true" />
            </ComposerSubmit>
          )}
        </ComposerFooter>
      </Composer>
    </div>
  );
}
