import type { ReactNode } from 'react';

export interface PageHeaderProps {
  readonly title: string;
  readonly description?: ReactNode;
  readonly trailing?: ReactNode;
}

export function PageHeader({ title, description, trailing }: PageHeaderProps) {
  return (
    <section className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-heading text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {title}
        </h1>
        {description !== undefined && (
          <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {trailing !== undefined && <div className="flex shrink-0 items-center gap-2">{trailing}</div>}
    </section>
  );
}
