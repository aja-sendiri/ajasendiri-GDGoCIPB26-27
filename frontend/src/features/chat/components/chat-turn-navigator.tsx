import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  formatMessageTime,
  type ChatTurnItem,
} from '../utils/chat-formatters';

export interface ChatTurnNavigatorProps {
  readonly turns: readonly ChatTurnItem[];
  readonly activeTurnId: string | null;
  readonly hoveredTurnId: string | null;
  readonly onHoverTurn: (turnId: string | null) => void;
  readonly onSelectTurn: (turnId: string) => void;
}

export function ChatTurnNavigator({
  turns,
  activeTurnId,
  hoveredTurnId,
  onHoverTurn,
  onSelectTurn,
}: ChatTurnNavigatorProps) {
  if (turns.length === 0) {
    return null;
  }

  const previewTurn =
    turns.find((turn) => turn.turnId === hoveredTurnId) ?? null;
  const resolvedActiveId =
    activeTurnId ?? turns[turns.length - 1]?.turnId ?? null;

  return (
    <nav
      aria-label="Navigasi giliran percakapan"
      onMouseLeave={() => onHoverTurn(null)}
      className="pointer-events-auto absolute top-1/2 left-3 z-20 hidden -translate-y-1/2 items-center md:flex"
    >
      <ul className="flex flex-col items-center gap-0 py-1.5">
        {turns.map((turn) => {
          const isHighlighted =
            turn.turnId === hoveredTurnId || turn.turnId === resolvedActiveId;

          return (
            <li key={turn.turnId} className="relative flex items-center">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onSelectTurn(turn.turnId)}
                onMouseEnter={() => onHoverTurn(turn.turnId)}
                onFocus={() => onHoverTurn(turn.turnId)}
                onBlur={() => onHoverTurn(null)}
                aria-label={`Pesan ${turn.turnNumber} dari ${turns.length}: ${turn.prompt}`}
                className="group h-2.5 w-4 cursor-pointer rounded-full p-0 hover:bg-transparent dark:hover:bg-transparent"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-[5px] rounded-full transition-[transform,background-color] duration-150',
                    isHighlighted
                      ? 'scale-125 bg-terracotta'
                      : 'bg-terracotta/40 group-hover:scale-125 group-hover:bg-terracotta/75',
                  )}
                />
              </Button>
            </li>
          );
        })}
      </ul>

      {previewTurn !== null ? (
        <div
          role="tooltip"
          className="pointer-events-none ml-2 w-56 rounded-lg border border-border bg-popover p-2.5 text-popover-foreground shadow-md"
        >
          <p className="line-clamp-2 text-xs leading-snug font-medium text-foreground">
            {previewTurn.prompt}
          </p>
          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
            {previewTurn.replyPreview}
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
            <span>
              {previewTurn.turnNumber} dari {turns.length}
            </span>
            <span>{formatMessageTime(previewTurn.createdAt)}</span>
          </div>
        </div>
      ) : null}
    </nav>
  );
}
