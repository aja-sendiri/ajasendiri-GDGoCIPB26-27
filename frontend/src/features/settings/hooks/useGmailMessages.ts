import { useCallback, useEffect, useState } from 'react';
import { getGmailMessageDetail, listGmailMessages } from '@/features/settings/api/gmail-api';
import type { GmailMessageDetail, GmailMessageSummary } from '@/features/settings/types/schema';
import { ApiError } from '@/lib/api-client';

export const GMAIL_INBOX_PAGE_SIZE = 10;

export interface UseGmailMessagesResult {
  readonly items: readonly GmailMessageSummary[];
  readonly total: number;
  readonly offset: number;
  readonly loading: boolean;
  readonly error: string | null;
  readonly search: string;
  readonly hasAttachmentsOnly: boolean;
  readonly selectedId: string | null;
  readonly detail: GmailMessageDetail | null;
  readonly detailLoading: boolean;
  readonly detailError: string | null;
  readonly setSearch: (value: string) => void;
  readonly setHasAttachmentsOnly: (value: boolean) => void;
  readonly setOffset: (value: number) => void;
  readonly refresh: () => void;
  readonly openMessage: (id: string) => void;
  readonly closeMessage: () => void;
}

interface ListSnapshot {
  readonly key: string;
  readonly items: readonly GmailMessageSummary[];
  readonly total: number;
  readonly error: string | null;
}

interface DetailSnapshot {
  readonly id: string;
  readonly detail: GmailMessageDetail | null;
  readonly error: string | null;
}

export function useGmailMessages(enabled: boolean): UseGmailMessagesResult {
  const [offset, setOffset] = useState(0);
  const [search, setSearchState] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [hasAttachmentsOnly, setHasAttachmentsState] = useState(false);
  const [revision, setRevision] = useState(0);
  const [listSnapshot, setListSnapshot] = useState<ListSnapshot>({
    key: '',
    items: [],
    total: 0,
    error: null,
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailSnapshot, setDetailSnapshot] = useState<DetailSnapshot | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const queryKey = `${offset}|${debouncedSearch}|${String(hasAttachmentsOnly)}|${revision}`;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const controller = new AbortController();
    listGmailMessages(
      {
        limit: GMAIL_INBOX_PAGE_SIZE,
        offset,
        q: debouncedSearch,
        hasAttachments: hasAttachmentsOnly,
      },
      controller.signal,
    ).then(
      (page) => {
        if (!controller.signal.aborted) {
          setListSnapshot({
            key: queryKey,
            items: page.items,
            total: page.meta.total,
            error: null,
          });
        }
      },
      (err: unknown) => {
        if (!controller.signal.aborted) {
          setListSnapshot((prev) => ({
            key: queryKey,
            items: prev.items,
            total: prev.total,
            error: err instanceof ApiError ? err.message : 'Gagal memuat kotak masuk Gmail.',
          }));
        }
      },
    );
    return () => controller.abort();
  }, [enabled, offset, debouncedSearch, hasAttachmentsOnly, revision, queryKey]);

  useEffect(() => {
    if (selectedId === null) {
      return;
    }
    const controller = new AbortController();
    getGmailMessageDetail(selectedId, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) {
          setDetailSnapshot({ id: selectedId, detail: result, error: null });
        }
      },
      (err: unknown) => {
        if (!controller.signal.aborted) {
          setDetailSnapshot({
            id: selectedId,
            detail: null,
            error: err instanceof ApiError ? err.message : 'Gagal memuat isi email.',
          });
        }
      },
    );
    return () => controller.abort();
  }, [selectedId]);

  const setSearch = useCallback((value: string) => {
    setSearchState(value);
    setOffset(0);
  }, []);

  const setHasAttachmentsOnly = useCallback((value: boolean) => {
    setHasAttachmentsState(value);
    setOffset(0);
  }, []);

  const refresh = useCallback(() => {
    setRevision((current) => current + 1);
  }, []);

  const openMessage = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const closeMessage = useCallback(() => {
    setSelectedId(null);
  }, []);

  const loading = enabled && listSnapshot.key !== queryKey;
  const detailMatches = selectedId !== null && detailSnapshot?.id === selectedId;
  const detailLoading = selectedId !== null && !detailMatches;

  return {
    items: listSnapshot.items,
    total: listSnapshot.total,
    offset,
    loading,
    error: listSnapshot.key === queryKey ? listSnapshot.error : null,
    search,
    hasAttachmentsOnly,
    selectedId,
    detail: detailMatches ? detailSnapshot.detail : null,
    detailLoading,
    detailError: detailMatches ? detailSnapshot.error : null,
    setSearch,
    setHasAttachmentsOnly,
    setOffset,
    refresh,
    openMessage,
    closeMessage,
  };
}
