import {
  DEFAULT_PAGE,
  createEnumFilterParser,
  createLimitParser,
  pageParser,
  searchQueryParser,
  uuidParamParser,
} from '@/lib/url-state';
import type { ApprovalActionTypeFilter } from '@/features/approvals/components/approval-toolbar';
import type { ApprovalTab } from '@/features/approvals/types/schema';

export const APPROVAL_URL_TABS = [
  'pending_review',
  'approved',
  'executing',
  'executed',
  'failed',
  'rejected',
] as const satisfies readonly ApprovalTab[];

export const APPROVAL_URL_ACTION_TYPES = [
  'all',
  'record_purchase',
  'record_sale',
  'stock_adjustment',
  'purchase_order_draft',
  'invoice_draft',
  'followup_message',
] as const satisfies readonly ApprovalActionTypeFilter[];

export const APPROVAL_PAGE_LIMITS = [20, 50, 100] as const;
export type ApprovalsUrlLimit = (typeof APPROVAL_PAGE_LIMITS)[number];

export const DEFAULT_APPROVAL_LIMIT: ApprovalsUrlLimit = 50;
export const DEFAULT_APPROVAL_STATUS: ApprovalTab = 'pending_review';
export const DEFAULT_APPROVAL_ACTION_TYPE: ApprovalActionTypeFilter = 'all';
export const MAX_APPROVALS_OFFSET = 10_000;

export const approvalsStatusParser = createEnumFilterParser(
  APPROVAL_URL_TABS,
  DEFAULT_APPROVAL_STATUS,
);

export const approvalsTypeParser = createEnumFilterParser(
  APPROVAL_URL_ACTION_TYPES,
  DEFAULT_APPROVAL_ACTION_TYPE,
);

export const approvalsLimitParser = createLimitParser(
  APPROVAL_PAGE_LIMITS,
  DEFAULT_APPROVAL_LIMIT,
);

export const approvalsDraftParser = uuidParamParser.withOptions({
  history: 'push',
});

export const approvalsListParsers = {
  status: approvalsStatusParser,
  type: approvalsTypeParser,
  q: searchQueryParser,
  page: pageParser,
  limit: approvalsLimitParser,
};

export interface ApprovalsListQueryInput {
  readonly status: ApprovalTab;
  readonly actionType: ApprovalActionTypeFilter;
  readonly searchQuery: string;
  readonly limit: ApprovalsUrlLimit;
  readonly offset: number;
}

export interface ApprovalsRange {
  readonly start: number;
  readonly end: number;
}

export interface DraftParamState {
  readonly hasDraftParam: boolean;
  readonly validDraftId: string | null;
  readonly isInvalidDraftParam: boolean;
}

export const DEFAULT_APPROVALS_LIST_QUERY: ApprovalsListQueryInput = {
  status: DEFAULT_APPROVAL_STATUS,
  actionType: DEFAULT_APPROVAL_ACTION_TYPE,
  searchQuery: '',
  limit: DEFAULT_APPROVAL_LIMIT,
  offset: 0,
};

function resolveSafeLimit(limit: number): number {
  const matched = APPROVAL_PAGE_LIMITS.find((item) => item === limit);
  return matched ?? DEFAULT_APPROVAL_LIMIT;
}

export function computeMaxApprovalsPage(limit: number): number {
  const safeLimit = resolveSafeLimit(limit);
  return Math.floor(MAX_APPROVALS_OFFSET / safeLimit) + 1;
}

export function clampApprovalsPage(page: number, limit: number): number {
  const maxPage = computeMaxApprovalsPage(limit);
  if (!Number.isFinite(page)) {
    return DEFAULT_PAGE;
  }
  const normalized = Math.trunc(page);
  if (normalized < DEFAULT_PAGE) {
    return DEFAULT_PAGE;
  }
  return Math.min(normalized, maxPage);
}

export function computeApprovalsOffset(page: number, limit: number): number {
  const safeLimit = resolveSafeLimit(limit);
  const clampedPage = clampApprovalsPage(page, safeLimit);
  return Math.min(Math.max(0, (clampedPage - 1) * safeLimit), MAX_APPROVALS_OFFSET);
}

export function computeApprovalsTotalPages(total: number, limit: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return 0;
  }
  const safeLimit = resolveSafeLimit(limit);
  return Math.ceil(Math.trunc(total) / safeLimit);
}

export function computeApprovalsReachableTotalPages(total: number, limit: number): number {
  const totalPages = computeApprovalsTotalPages(total, limit);
  if (totalPages === 0) {
    return 0;
  }
  return Math.min(totalPages, computeMaxApprovalsPage(limit));
}

export function isApprovalsPageOutOfRange(
  total: number,
  page: number,
  limit: number,
): boolean {
  const totalPages = computeApprovalsTotalPages(total, limit);
  return totalPages > 0 && page > totalPages;
}

export function computeApprovalsRange(
  total: number,
  page: number,
  limit: number,
): ApprovalsRange | null {
  if (!Number.isFinite(total) || total <= 0) {
    return null;
  }
  const safeTotal = Math.trunc(total);
  const safeLimit = resolveSafeLimit(limit);
  if (isApprovalsPageOutOfRange(safeTotal, page, safeLimit)) {
    return null;
  }
  const offset = computeApprovalsOffset(page, safeLimit);
  if (offset >= safeTotal) {
    return null;
  }
  return {
    start: offset + 1,
    end: Math.min(offset + safeLimit, safeTotal),
  };
}

export function resolveDraftParamState(
  draftId: string | null,
  rawDraftParam: string | null,
): DraftParamState {
  const hasRawParam = rawDraftParam !== null && rawDraftParam.trim() !== '';
  if (draftId !== null) {
    return {
      hasDraftParam: true,
      validDraftId: draftId,
      isInvalidDraftParam: false,
    };
  }
  if (hasRawParam) {
    return {
      hasDraftParam: true,
      validDraftId: null,
      isInvalidDraftParam: true,
    };
  }
  return {
    hasDraftParam: false,
    validDraftId: null,
    isInvalidDraftParam: false,
  };
}

export function buildResetFiltersPatch(): {
  readonly type: ApprovalActionTypeFilter;
  readonly q: string;
  readonly page: number;
} {
  return {
    type: DEFAULT_APPROVAL_ACTION_TYPE,
    q: '',
    page: DEFAULT_PAGE,
  };
}

export function areApprovalsListQueriesEqual(
  left: ApprovalsListQueryInput | null,
  right: ApprovalsListQueryInput | null,
): boolean {
  if (left === right) {
    return true;
  }
  if (left === null || right === null) {
    return false;
  }
  return (
    left.status === right.status &&
    left.actionType === right.actionType &&
    left.searchQuery === right.searchQuery &&
    left.limit === right.limit &&
    left.offset === right.offset
  );
}
