import { Loader2Icon } from 'lucide-react';

export interface AuthLoadingCardProps {
  readonly label?: string;
}

export function AuthLoadingCard({ label = 'Memuat...' }: AuthLoadingCardProps) {
  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-background p-4">
      <div role="status" aria-live="polite" className="flex items-center justify-center">
        <Loader2Icon
          className="size-6 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
        <span className="sr-only">{label}</span>
      </div>
    </div>
  );
}
