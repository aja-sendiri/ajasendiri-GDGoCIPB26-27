import { RefreshCwIcon, RotateCcwIcon, SearchIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ApprovalActionType } from '@/features/approvals/types/schema';

export type ApprovalActionTypeFilter = ApprovalActionType | 'all';

export interface ApprovalToolbarProps {
  readonly actionTypeFilter: ApprovalActionTypeFilter;
  readonly onActionTypeFilterChange: (value: ApprovalActionTypeFilter) => void;
  readonly searchQuery: string;
  readonly onSearchQueryChange: (value: string) => void;
  readonly onResetFilters?: (() => void) | undefined;
  readonly isRefreshing?: boolean | undefined;
  readonly onRefresh?: (() => void) | undefined;
}

const ACTION_TYPE_OPTIONS: ReadonlyArray<{
  readonly value: ApprovalActionTypeFilter;
  readonly label: string;
}> = [
  { value: 'all', label: 'Semua tipe aksi' },
  { value: 'record_purchase', label: 'Catat pembelian' },
  { value: 'record_sale', label: 'Catat penjualan' },
  { value: 'stock_adjustment', label: 'Penyesuaian stok' },
  { value: 'purchase_order_draft', label: 'Draf purchase order' },
  { value: 'invoice_draft', label: 'Draf invoice' },
  { value: 'followup_message', label: 'Tindak lanjut tagihan' },
];

export function ApprovalToolbar({
  actionTypeFilter,
  onActionTypeFilterChange,
  searchQuery,
  onSearchQueryChange,
  onResetFilters,
  isRefreshing = false,
  onRefresh,
}: ApprovalToolbarProps) {
  const selectedLabel =
    ACTION_TYPE_OPTIONS.find((option) => option.value === actionTypeFilter)?.label ??
    'Semua tipe aksi';
  const hasActiveFilter = actionTypeFilter !== 'all' || searchQuery.trim() !== '';

  function handleActionTypeChange(nextValue: string): void {
    const matched = ACTION_TYPE_OPTIONS.find((option) => option.value === nextValue);
    if (matched !== undefined) {
      onActionTypeFilterChange(matched.value);
    }
  }

  function handleReset(): void {
    if (onResetFilters !== undefined) {
      onResetFilters();
      return;
    }
    onActionTypeFilterChange('all');
    onSearchQueryChange('');
  }

  return (
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative min-w-0 flex-1">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={searchQuery}
          onChange={(event) => onSearchQueryChange(event.target.value)}
          placeholder="Cari judul atau ringkasan draf..."
          aria-label="Cari draf persetujuan"
          className="min-h-11 cursor-text pr-11 pl-9 sm:min-h-9 sm:pr-9"
        />
        {searchQuery !== '' && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onSearchQueryChange('')}
            aria-label="Bersihkan pencarian"
            className="absolute top-1/2 right-0 size-11 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground sm:right-1 sm:size-7"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="flex min-w-0 items-center sm:shrink-0">
        <Select value={actionTypeFilter} onValueChange={handleActionTypeChange}>
          <SelectTrigger
            aria-label="Filter tipe aksi"
            className="min-h-11 min-w-0 flex-1 bg-background data-[size=default]:h-11 sm:min-h-9 sm:w-52 sm:flex-none sm:data-[size=default]:h-9"
          >
            <SelectValue placeholder="Semua tipe aksi">{selectedLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent position="popper" align="end">
            {ACTION_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value} className="min-h-10 sm:min-h-8">
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div
          aria-hidden={!hasActiveFilter}
          data-testid="approval-reset-filter-wrapper"
          className={
            hasActiveFilter
              ? 'ml-2 max-w-14 p-1 -m-1 overflow-visible opacity-100 transition-[max-width,opacity,margin-left] duration-200 ease-in-out motion-reduce:transition-none sm:max-w-32'
              : 'pointer-events-none ml-0 max-w-0 overflow-hidden opacity-0 transition-[max-width,opacity,margin-left] duration-200 ease-in-out motion-reduce:transition-none'
          }
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            tabIndex={hasActiveFilter ? 0 : -1}
            aria-label="Reset filter"
            className="min-h-11 w-11 shrink-0 cursor-pointer px-0 text-muted-foreground hover:text-foreground sm:min-h-9 sm:w-auto sm:px-2.5"
          >
            <RotateCcwIcon className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </Button>
        </div>

        {onRefresh !== undefined && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={isRefreshing}
            onClick={onRefresh}
            aria-label="Muat ulang daftar persetujuan"
            className="ml-2 size-11 shrink-0 cursor-pointer disabled:cursor-not-allowed sm:size-9"
          >
            <RefreshCwIcon
              aria-hidden="true"
              className={isRefreshing ? 'size-4 animate-spin' : 'size-4'}
            />
          </Button>
        )}
      </div>
    </div>
  );
}
