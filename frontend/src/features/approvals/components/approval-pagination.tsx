import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  APPROVAL_PAGE_LIMITS,
  computeApprovalsRange,
  computeApprovalsReachableTotalPages,
  computeApprovalsTotalPages,
  type ApprovalsUrlLimit,
} from '@/features/approvals/hooks/approvals-url-state';

export interface ApprovalPaginationProps {
  readonly total: number;
  readonly page: number;
  readonly limit: ApprovalsUrlLimit;
  readonly isBusy?: boolean;
  readonly onPageChange: (nextPage: number) => void;
  readonly onLimitChange: (nextLimit: ApprovalsUrlLimit) => void;
}

const NUMBER_FORMATTER = new Intl.NumberFormat('id-ID');

export function ApprovalPagination({
  total,
  page,
  limit,
  isBusy = false,
  onPageChange,
  onLimitChange,
}: ApprovalPaginationProps) {
  if (total <= 0) {
    return null;
  }

  const range = computeApprovalsRange(total, page, limit);
  if (range === null) {
    return null;
  }

  const totalPages = computeApprovalsTotalPages(total, limit);
  const maxReachablePage = computeApprovalsReachableTotalPages(total, limit);
  const canGoPrevious = page > 1 && !isBusy;
  const canGoNext = page < maxReachablePage && !isBusy;

  function handleLimitChange(rawValue: string): void {
    const parsed = Number.parseInt(rawValue, 10);
    const matched = APPROVAL_PAGE_LIMITS.find((item) => item === parsed);
    if (matched !== undefined) {
      onLimitChange(matched);
    }
  }

  return (
    <nav
      aria-label="Navigasi halaman persetujuan"
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-card-foreground lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground tabular-nums sm:text-sm">
          Menampilkan{' '}
          <span className="font-medium whitespace-nowrap text-foreground">
            {NUMBER_FORMATTER.format(range.start)}-{NUMBER_FORMATTER.format(range.end)}
          </span>{' '}
          dari{' '}
          <span className="font-medium whitespace-nowrap text-foreground">
            {NUMBER_FORMATTER.format(total)}
          </span>{' '}
          draf
        </p>

        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums lg:hidden">
          {NUMBER_FORMATTER.format(page)}/{NUMBER_FORMATTER.format(totalPages)}
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 lg:justify-end">
        <div className="flex items-center gap-2 sm:gap-3">
          <Select
            value={String(limit)}
            onValueChange={handleLimitChange}
            disabled={isBusy}
          >
            <SelectTrigger
              aria-label="Jumlah draf per halaman"
              className="min-h-11 w-full bg-background data-[size=default]:h-11 sm:min-h-9 sm:w-44 sm:data-[size=default]:h-9"
            >
              <SelectValue>{limit} per halaman</SelectValue>
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              {APPROVAL_PAGE_LIMITS.map((option) => (
                <SelectItem
                  key={option}
                  value={String(option)}
                  className="min-h-10 sm:min-h-8"
                >
                  {option} per halaman
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <span className="hidden text-xs whitespace-nowrap text-muted-foreground tabular-nums lg:inline sm:text-sm">
            Halaman{' '}
            <span className="font-medium text-foreground">{NUMBER_FORMATTER.format(page)}</span>{' '}
            dari{' '}
            <span className="font-medium text-foreground">
              {NUMBER_FORMATTER.format(totalPages)}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canGoPrevious}
            onClick={() => onPageChange(page - 1)}
            aria-label="Halaman sebelumnya"
            className="min-h-11 cursor-pointer disabled:cursor-not-allowed sm:min-h-9"
          >
            <ChevronLeftIcon data-icon="inline-start" />
            Sebelumnya
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canGoNext}
            onClick={() => onPageChange(page + 1)}
            aria-label="Halaman berikutnya"
            className="min-h-11 cursor-pointer disabled:cursor-not-allowed sm:min-h-9"
          >
            Berikutnya
            <ChevronRightIcon data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </nav>
  );
}
