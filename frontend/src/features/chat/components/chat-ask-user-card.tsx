import { useState, type FormEvent } from 'react';
import { HelpCircleIcon, SendIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import type { AskUserPayload } from '../types/schema';

export interface ChatAskUserCardProps {
  readonly askUser: AskUserPayload;
  readonly disabled?: boolean;
  readonly onAnswer: (answer: string) => Promise<void>;
}

export function ChatAskUserCard({
  askUser,
  disabled = false,
  onAnswer,
}: ChatAskUserCardProps) {
  const [freeText, setFreeText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const submitAnswer = async (value: string, clearFreeText: boolean) => {
    if (disabled || submitting) {
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onAnswer(value);
      if (clearFreeText) {
        setFreeText('');
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error && err.message.trim() !== ''
          ? err.message
          : 'Gagal mengirim jawaban. Silakan coba lagi.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectOption = async (label: string) => {
    await submitAnswer(label, false);
  };

  const handleSubmitText = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = freeText.trim();
    if (trimmed === '') {
      return;
    }
    await submitAnswer(trimmed, true);
  };

  const isBusy = disabled || submitting;

  return (
    <Item
      variant="outline"
      className="w-full flex-col items-stretch gap-3 rounded-xl border-primary/30 bg-card p-3.5"
    >
      <div className="flex items-start gap-3">
        <ItemMedia
          variant="icon"
          className="mt-0.5 size-8 shrink-0 rounded-lg bg-primary/10 text-primary"
        >
          <HelpCircleIcon className="size-4" aria-hidden="true" />
        </ItemMedia>
        <ItemContent className="min-w-0 gap-1">
          <ItemTitle className="text-sm font-semibold text-foreground">
            {askUser.question}
          </ItemTitle>
          {askUser.context !== null && askUser.context !== undefined && askUser.context !== '' ? (
            <ItemDescription className="text-xs text-muted-foreground">
              {askUser.context}
            </ItemDescription>
          ) : null}
        </ItemContent>
      </div>

      {errorMessage !== null ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {errorMessage}
        </p>
      ) : null}

      {askUser.options.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {askUser.options.map((option) => (
            <Button
              key={option.label}
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => {
                void handleSelectOption(option.label);
              }}
              className="h-auto min-h-11 cursor-pointer flex-col items-start gap-0.5 px-3 py-2 text-left disabled:cursor-not-allowed sm:min-h-9"
            >
              <span className="text-xs font-medium text-foreground">{option.label}</span>
              {option.description !== null &&
              option.description !== undefined &&
              option.description !== '' ? (
                <span className="text-[11px] font-normal text-muted-foreground">
                  {option.description}
                </span>
              ) : null}
            </Button>
          ))}
        </div>
      ) : null}

      {askUser.allow_free_text !== false ? (
        <form onSubmit={(event) => void handleSubmitText(event)} className="flex items-center gap-2">
          <Input
            value={freeText}
            onChange={(event) => setFreeText(event.target.value)}
            placeholder="Tulis jawaban Anda..."
            aria-label="Jawaban pertanyaan"
            disabled={isBusy}
            className="min-h-11 flex-1 text-base sm:min-h-9 sm:text-sm"
          />
          <Button
            type="submit"
            size="sm"
            disabled={isBusy || freeText.trim() === ''}
            className="min-h-11 shrink-0 cursor-pointer gap-1.5 px-3 disabled:cursor-not-allowed sm:min-h-9"
          >
            <SendIcon className="size-3.5" aria-hidden="true" />
            Kirim
          </Button>
        </form>
      ) : null}
    </Item>
  );
}
