import { ImageIcon } from 'lucide-react';

export interface AuthVisualPanelProps {
  readonly imageSrc?: string;
  readonly imageAlt?: string;
}

export function AuthVisualPanel({
  imageSrc,
  imageAlt = 'Small business owner reviewing operational drafts at a wooden desk',
}: AuthVisualPanelProps) {
  return (
    <section
      aria-label="Artha editorial visual"
      className="relative mx-auto aspect-[4/5] w-full max-w-[480px] overflow-hidden rounded-2xl border border-border bg-secondary lg:h-[calc(100svh-7rem)] lg:max-h-[680px] lg:w-auto lg:max-w-full"
    >
      {imageSrc !== undefined ? (
        <img
          src={imageSrc}
          alt={imageAlt}
          className="size-full object-cover object-center"
        />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
          <div className="flex size-12 items-center justify-center rounded-xl border border-dashed border-border bg-background/60">
            <ImageIcon className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">Editorial image placeholder</p>
            <p className="text-xs text-muted-foreground">Recommended 4:5 vertical image</p>
          </div>
        </div>
      )}
    </section>
  );
}
