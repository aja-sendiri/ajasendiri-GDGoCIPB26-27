import { SearchIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ApprovalActionType } from '../types/schema';

export type ApprovalActionTypeFilter = ApprovalActionType | 'all';

export interface ApprovalToolbarProps {
  readonly actionTypeFilter: ApprovalActionTypeFilter;
  readonly onActionTypeFilterChange: (value: ApprovalActionTypeFilter) => void;
  readonly searchQuery: string;
  readonly onSearchQueryChange: (value: string) => void;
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
}: ApprovalToolbarProps) {
  const selectedLabel =
    ACTION_TYPE_OPTIONS.find((option) => option.value === actionTypeFilter)?.label ??
    'Semua tipe aksi';

  function handleActionTypeChange(nextValue: string): void {
    const matched = ACTION_TYPE_OPTIONS.find((option) => option.value === nextValue);
    if (matched !== undefined) {
      onActionTypeFilterChange(matched.value);
    }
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
          className="min-h-11 pr-11 pl-9 sm:min-h-9 sm:pr-9"
        />
        {searchQuery !== '' && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onSearchQueryChange('')}
            aria-label="Bersihkan pencarian"
            className="absolute top-1/2 right-0 size-11 -translate-y-1/2 cursor-pointer sm:right-1 sm:size-7"
          >
            <XIcon className="size-4" />
          </Button>
        )}
      </div>

      <Select value={actionTypeFilter} onValueChange={handleActionTypeChange}>
        <SelectTrigger
          aria-label="Filter tipe aksi"
          className="min-h-11 w-full bg-background data-[size=default]:h-11 sm:min-h-9 sm:w-56 sm:data-[size=default]:h-9"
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
    </div>
  );
}
