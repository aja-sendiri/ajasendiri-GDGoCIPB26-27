import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface DetailGridProps {
  readonly children: ReactNode;
  readonly className?: string;
}

export function DetailGrid({ children, className }: DetailGridProps) {
  return (
    <dl
      className={cn(
        'grid grid-cols-1 gap-x-6 gap-y-3 border-t border-border pt-3 sm:grid-cols-2',
        className,
      )}
    >
      {children}
    </dl>
  );
}

export interface DetailItemProps {
  readonly label: string;
  readonly value: string;
  readonly mono?: boolean;
  readonly fullWidth?: boolean;
}

export function DetailItem({
  label,
  value,
  mono = false,
  fullWidth = false,
}: DetailItemProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-0.5', fullWidth && 'sm:col-span-2')}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'text-sm text-foreground break-words',
          mono && 'font-mono tabular-nums',
        )}
      >
        {value}
      </dd>
    </div>
  );
}
