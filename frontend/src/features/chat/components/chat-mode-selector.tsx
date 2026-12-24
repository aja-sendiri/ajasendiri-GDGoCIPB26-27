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
        className="h-9 min-h-9 w-auto min-w-28 cursor-pointer rounded-full border-border bg-background/80 px-3 text-xs font-medium text-foreground shadow-none md:h-7 md:min-h-7"
      >
        <SelectValue placeholder="Mode" />
      </SelectTrigger>
      <SelectContent align="start" className="w-72">
        {AGENT_MODE_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value} className="cursor-pointer py-2">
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
