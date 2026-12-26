import { WrenchIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';

export function SkillsLoadingSkeleton() {
  return (
    <>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card md:hidden">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="flex min-h-16 items-center gap-3 px-4 py-3.5">
            <Skeleton className="size-10 shrink-0 rounded-lg" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-3/4" />
            </div>
            <Skeleton className="h-6 w-10 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
      <div className="hidden grid-cols-2 gap-4 md:grid lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div
            key={index}
            className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 shrink-0 rounded-lg" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/4" />
              </div>
            </div>
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
    </>
  );
}

export interface SkillsEmptyStateProps {
  readonly hasActiveFilter: boolean;
  readonly onResetFilters: () => void;
}

export function SkillsEmptyState({
  hasActiveFilter,
  onResetFilters,
}: SkillsEmptyStateProps) {
  return (
    <Empty className="rounded-xl border border-dashed border-border bg-card py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <WrenchIcon className="size-5" aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          {hasActiveFilter ? 'Tidak ada skill yang cocok' : 'Belum ada skill'}
        </EmptyTitle>
        <EmptyDescription>
          {hasActiveFilter
            ? 'Coba ubah filter atau kata kunci pencarian.'
            : 'Tambahkan skill pertama untuk memandu respons Artha AI di workspace ini.'}
        </EmptyDescription>
      </EmptyHeader>
      {hasActiveFilter ? (
        <EmptyContent>
          <Button
            type="button"
            variant="outline"
            onClick={onResetFilters}
            className="min-h-11 cursor-pointer sm:min-h-9"
          >
            Reset filter
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  );
}
