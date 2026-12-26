import { RefreshCwIcon, RotateCcwIcon, SearchIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface SkillsToolbarProps {
  readonly searchQuery: string;
  readonly hasActiveFilter: boolean;
  readonly isRefreshDisabled: boolean;
  readonly isRefreshing: boolean;
  readonly onSearchChange: (value: string) => void;
  readonly onResetFilters: () => void;
  readonly onRefresh: () => void;
}

export function SkillsToolbar({
  searchQuery,
  hasActiveFilter,
  isRefreshDisabled,
  isRefreshing,
  onSearchChange,
  onResetFilters,
  onRefresh,
}: SkillsToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="relative w-full sm:max-w-xs">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Cari nama atau perintah skill..."
          aria-label="Cari skill"
          className="min-h-11 cursor-text pr-12 pl-9 sm:min-h-9 sm:pr-10"
        />
        {searchQuery !== '' ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Bersihkan pencarian"
            onClick={() => onSearchChange('')}
            className="absolute top-1/2 right-0 size-11 -translate-y-1/2 cursor-pointer text-muted-foreground hover:bg-muted hover:text-foreground sm:right-1.5 sm:size-7"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      <div className="flex items-center">
        <div
          aria-hidden={!hasActiveFilter}
          inert={!hasActiveFilter}
          className={cn(
            'grid transition-[grid-template-columns,opacity,margin-right] duration-200 ease-in-out motion-reduce:transition-none',
            hasActiveFilter
              ? 'mr-2 grid-cols-[1fr] opacity-100'
              : 'pointer-events-none mr-0 grid-cols-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden p-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="min-h-11 cursor-pointer whitespace-nowrap text-muted-foreground hover:text-foreground sm:min-h-9"
            >
              <RotateCcwIcon className="size-3.5" aria-hidden="true" />
              Reset filter
            </Button>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={isRefreshDisabled}
          aria-label="Muat ulang daftar skill"
          onClick={onRefresh}
          className="min-h-11 min-w-11 shrink-0 cursor-pointer disabled:pointer-events-auto disabled:cursor-not-allowed sm:min-h-9 sm:min-w-9"
        >
          <RefreshCwIcon
            className={cn('size-4', isRefreshing && 'animate-spin motion-reduce:animate-none')}
            aria-hidden="true"
          />
        </Button>
      </div>
    </div>
  );
}
