import type { ContextAiStatus, ContextSourceType } from '@/features/chat/types/schema';
import {
  DEFAULT_PAGE,
  createEnumFilterParser,
  createLimitParser,
  pageParser,
  searchQueryParser,
} from '@/lib/url-state';

export const FILES_TYPE_FILTERS = [
  'all',
  'xlsx',
  'pdf',
  'image',
  'zip',
  'chat_text',
] as const satisfies readonly ('all' | ContextSourceType)[];
export type FilesTypeFilter = (typeof FILES_TYPE_FILTERS)[number];

export const FILES_STATUS_FILTERS = [
  'all',
  'pending',
  'processing',
  'completed',
  'failed',
] as const satisfies readonly ('all' | ContextAiStatus)[];
export type FilesStatusFilter = (typeof FILES_STATUS_FILTERS)[number];

export const FILES_PAGE_LIMITS = [20, 50, 100] as const;
export type FilesUrlLimit = (typeof FILES_PAGE_LIMITS)[number];

export const DEFAULT_FILES_TYPE: FilesTypeFilter = 'all';
export const DEFAULT_FILES_STATUS: FilesStatusFilter = 'all';
export const DEFAULT_FILES_LIMIT: FilesUrlLimit = 20;
export const MAX_FILES_OFFSET = 10_000;

export const filesTypeParser = createEnumFilterParser(FILES_TYPE_FILTERS, DEFAULT_FILES_TYPE);
export const filesStatusParser = createEnumFilterParser(
  FILES_STATUS_FILTERS,
  DEFAULT_FILES_STATUS,
);
export const filesLimitParser = createLimitParser(FILES_PAGE_LIMITS, DEFAULT_FILES_LIMIT);

export const filesListParsers = {
  q: searchQueryParser,
  type: filesTypeParser,
  status: filesStatusParser,
  page: pageParser,
  limit: filesLimitParser,
};

export interface FilesRange {
  readonly start: number;
  readonly end: number;
}

function resolveSafeLimit(limit: number): number {
  const matched = FILES_PAGE_LIMITS.find((item) => item === limit);
  return matched ?? DEFAULT_FILES_LIMIT;
}

export function computeMaxFilesPage(limit: number): number {
  const safeLimit = resolveSafeLimit(limit);
  return Math.floor(MAX_FILES_OFFSET / safeLimit) + 1;
}

export function clampFilesPage(page: number, limit: number): number {
  const maxPage = computeMaxFilesPage(limit);
  if (!Number.isFinite(page)) {
    return DEFAULT_PAGE;
  }
  const normalized = Math.trunc(page);
  if (normalized < DEFAULT_PAGE) {
    return DEFAULT_PAGE;
  }
  return Math.min(normalized, maxPage);
}

export function computeFilesOffset(page: number, limit: number): number {
  const safeLimit = resolveSafeLimit(limit);
  const clampedPage = clampFilesPage(page, safeLimit);
  return Math.min(Math.max(0, (clampedPage - 1) * safeLimit), MAX_FILES_OFFSET);
}

export function computeFilesTotalPages(total: number, limit: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return 0;
  }
  const safeLimit = resolveSafeLimit(limit);
  return Math.ceil(total / safeLimit);
}

export function computeFilesReachableTotalPages(total: number, limit: number): number {
  const totalPages = computeFilesTotalPages(total, limit);
  if (totalPages === 0) {
    return 0;
  }
  return Math.min(totalPages, computeMaxFilesPage(limit));
}

export function computeFilesRange(
  total: number,
  page: number,
  limit: number,
): FilesRange | null {
  if (!Number.isFinite(total) || total <= 0) {
    return null;
  }
  const safeLimit = resolveSafeLimit(limit);
  const offset = computeFilesOffset(page, safeLimit);
  if (offset >= total) {
    return null;
  }
  return {
    start: offset + 1,
    end: Math.min(total, offset + safeLimit),
  };
}

export function isFilesPageOutOfRange(
  total: number,
  page: number,
  limit: number,
): boolean {
  if (!Number.isFinite(total) || total <= 0) {
    return false;
  }
  const safeLimit = resolveSafeLimit(limit);
  const offset = computeFilesOffset(page, safeLimit);
  return offset >= total;
}

export function buildFilesResetPatch() {
  return {
    q: '',
    type: DEFAULT_FILES_TYPE,
    status: DEFAULT_FILES_STATUS,
    page: DEFAULT_PAGE,
  };
}

export function buildFilesFeedQueryKey(
  workspaceId: string | null,
  type: FilesTypeFilter,
  status: FilesStatusFilter,
  q: string,
  limit: number,
  offset: number,
): string {
  return `${workspaceId ?? 'none'}::${type}::${status}::${q.trim()}::${limit}::${offset}`;
}

export function shouldSkipFilesStaleOffsetFetch(
  previousWorkspaceId: string | null,
  activeWorkspaceId: string | null,
  offset: number,
): boolean {
  return (
    previousWorkspaceId !== null &&
    activeWorkspaceId !== null &&
    previousWorkspaceId !== activeWorkspaceId &&
    offset !== 0
  );
}
