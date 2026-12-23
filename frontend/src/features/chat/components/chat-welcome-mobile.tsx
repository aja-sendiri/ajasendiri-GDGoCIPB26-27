import { ArrowUpRightIcon } from 'lucide-react';
import { CHAT_WELCOME_SUGGESTIONS } from '../utils/chat-commands';

export interface ChatWelcomeMobileProps {
  readonly onSelectSuggestion: (prompt: string) => void;
  readonly disabled?: boolean;
}

export function ChatWelcomeMobile({
  onSelectSuggestion,
  disabled = false,
}: ChatWelcomeMobileProps) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-5 px-4 py-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Asisten Operasional Artha
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Cek stok, kontak, atau siapkan draf aksi. Semua perubahan tetap menunggu
          persetujuan Anda.
        </p>
      </div>
      <div className="flex flex-col gap-2.5">
        {CHAT_WELCOME_SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelectSuggestion(suggestion.prompt)}
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors active:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground">
                {suggestion.title}
              </span>
              <span className="text-xs text-muted-foreground">
                {suggestion.description}
              </span>
            </div>
            <ArrowUpRightIcon className="size-4 shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
    </div>
  );
}
