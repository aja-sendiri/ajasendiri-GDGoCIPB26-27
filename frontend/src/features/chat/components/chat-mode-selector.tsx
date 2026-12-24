import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { AgentMode } from '../types/schema';
import { AGENT_MODE_OPTIONS } from '../utils/chat-commands';

export interface ChatModeSelectorProps {
  readonly mode: AgentMode;
  readonly onModeChange: (mode: AgentMode) => void;
  readonly disabled?: boolean;
}

export function ChatModeSelector({
  mode,
  onModeChange,
  disabled = false,
}: ChatModeSelectorProps) {
  const selected =
    AGENT_MODE_OPTIONS.find((option) => option.value === mode) ?? AGENT_MODE_OPTIONS[1]!;

  return (
    <Select
      value={mode}
      onValueChange={(value) => {
        if (value === 'plan' || value === 'manual' || value === 'auto' || value === 'allow') {
          onModeChange(value);
        }
      }}
      disabled={disabled}
    >
      <SelectTrigger
        size="sm"
        aria-label="Mode agen"
        title={selected.description}
        className="h-11 min-h-11 w-auto min-w-24 max-w-32 shrink-0 cursor-pointer rounded-full border border-transparent bg-transparent px-3 text-xs font-medium text-foreground shadow-none transition-[border-color,background-color,color] duration-200 ease-in-out motion-reduce:transition-none hover:border-border hover:bg-muted/50 data-[state=open]:border-border data-[state=open]:bg-muted/50 dark:border-transparent dark:bg-transparent dark:hover:border-border dark:hover:bg-muted/50 dark:data-[state=open]:border-border dark:data-[state=open]:bg-muted/50 md:h-7 md:min-h-7"
      >
        <SelectValue placeholder="Mode">{selected.label}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" side="top" sideOffset={6} align="start" className="w-72">
        {AGENT_MODE_OPTIONS.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="min-h-11 cursor-pointer py-2 md:min-h-0"
          >
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-foreground">{option.label}</span>
              <span className="text-[11px] leading-snug text-muted-foreground">
                {option.description}
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
