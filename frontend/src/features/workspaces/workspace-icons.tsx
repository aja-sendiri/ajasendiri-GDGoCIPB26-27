import { cn } from '@/lib/utils';
import {
  WORKSPACE_ICON_LABEL_MAP,
  WORKSPACE_ICON_MAP,
  normalizeWorkspaceIcon,
} from './workspace-icon-map';
import { WORKSPACE_ICONS, type WorkspaceIcon } from './workspaces.types';

export interface WorkspaceIconBadgeProps {
  readonly icon: string | null | undefined;
  readonly size?: 'sm' | 'md';
  readonly tone?: 'primary' | 'muted';
  readonly className?: string;
}

export function WorkspaceIconBadge({
  icon,
  size = 'md',
  tone = 'muted',
  className,
}: WorkspaceIconBadgeProps) {
  const Icon = WORKSPACE_ICON_MAP[normalizeWorkspaceIcon(icon)];
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-lg',
        size === 'sm' ? 'size-6 rounded-md' : 'size-8',
        tone === 'primary'
          ? 'bg-sidebar-primary text-sidebar-primary-foreground'
          : 'bg-muted text-foreground',
        className,
      )}
    >
      <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} />
    </div>
  );
}

export interface WorkspaceIconPickerProps {
  readonly value: WorkspaceIcon;
  readonly onChange: (icon: WorkspaceIcon) => void;
  readonly disabled?: boolean;
  readonly label?: string;
  readonly id?: string;
}

export function WorkspaceIconPicker({
  value,
  onChange,
  disabled = false,
  label = 'Ikon workspace',
  id,
}: WorkspaceIconPickerProps) {
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={label} id={id}>
      <span className="text-sm font-medium text-foreground">{label}</span>
      <div className="grid max-w-xs grid-cols-4 gap-1.5 sm:grid-cols-6 sm:gap-2">
        {WORKSPACE_ICONS.map((key) => {
          const Icon = WORKSPACE_ICON_MAP[key];
          const optionLabel = WORKSPACE_ICON_LABEL_MAP[key];
          const selected = value === key;
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              aria-label={`Pilih ikon ${optionLabel}`}
              aria-pressed={selected}
              title={optionLabel}
              onClick={() => onChange(key)}
              className={cn(
                'flex min-h-11 min-w-11 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 sm:min-w-9',
                selected
                  ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary/30'
                  : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
                disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
              )}
            >
              <Icon className="size-4" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
