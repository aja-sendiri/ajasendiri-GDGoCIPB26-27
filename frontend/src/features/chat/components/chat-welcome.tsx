import { ArrowUpRightIcon } from 'lucide-react';
import {
  CHAT_WELCOME_SUGGESTIONS,
  type ChatWelcomeSuggestion,
} from '../utils/chat-commands';

export interface ChatWelcomeProps {
  readonly onSelectSuggestion: (prompt: string) => void;
  readonly disabled?: boolean;
}

function SuggestionButton({
  suggestion,
  disabled,
  onSelect,
}: {
  readonly suggestion: ChatWelcomeSuggestion;
  readonly disabled: boolean;
  readonly onSelect: (prompt: string) => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(suggestion.prompt)}
      className="group flex min-h-20 w-full flex-col justify-between gap-1.5 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-ring/40 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium text-foreground">
          {suggestion.title}
        </span>
        <ArrowUpRightIcon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
      </div>
      <span className="text-xs leading-relaxed text-muted-foreground">
        {suggestion.description}
      </span>
    </button>
  );
}

export function ChatWelcome({
  onSelectSuggestion,
  disabled = false,
}: ChatWelcomeProps) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Asisten Operasional Artha
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
          Periksa stok, kontak, atau riwayat persetujuan. Setiap perubahan data disusun
          sebagai draf dan wajib Anda tinjau di halaman Persetujuan.
        </p>
      </div>
      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        {CHAT_WELCOME_SUGGESTIONS.map((suggestion) => (
          <SuggestionButton
            key={suggestion.id}
            suggestion={suggestion}
            disabled={disabled}
            onSelect={onSelectSuggestion}
          />
        ))}
      </div>
    </div>
  );
}
