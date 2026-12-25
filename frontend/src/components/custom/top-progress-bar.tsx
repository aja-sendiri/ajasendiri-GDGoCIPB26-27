import { useTopProgressBar } from '@/hooks/useTopProgressBar';
import { cn } from '@/lib/utils';

export interface TopProgressBarProps {
  readonly loading?: boolean;
}

export function TopProgressBar({ loading = false }: TopProgressBarProps) {
  const { visible, progress } = useTopProgressBar(loading);

  return (
    <div
      role="progressbar"
      aria-label="Memuat halaman"
      aria-hidden={!visible}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={visible ? Math.round(progress * 100) : 0}
      data-slot="top-progress-bar"
      data-state={visible ? 'loading' : 'idle'}
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-100 h-[2.5px] transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div
        className="h-full w-full origin-left transform-gpu bg-primary shadow-[0_0_8px_color-mix(in_oklch,var(--primary)_60%,transparent)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}
