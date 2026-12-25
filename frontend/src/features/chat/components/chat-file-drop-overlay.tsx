import { UploadCloudIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ChatFileDropOverlayProps {
  readonly visible: boolean;
  readonly label?: string;
  readonly fixed?: boolean;
}

export function ChatFileDropOverlay({
  visible,
  label = 'Lepas file untuk melampirkan',
  fixed = false,
}: ChatFileDropOverlayProps) {
  return (
    <div
      aria-hidden={!visible}
      className={cn(
        'pointer-events-none z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-primary/50 bg-primary/5 backdrop-blur-[1px] transition-opacity duration-150 ease-out motion-reduce:transition-none',
        fixed ? 'fixed inset-4' : 'absolute inset-2',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div className="flex flex-col items-center gap-2 rounded-xl border border-primary/25 bg-card/90 px-5 py-4 text-center shadow-sm">
        <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          <UploadCloudIcon className="size-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-foreground">{label}</p>
      </div>
    </div>
  );
}
