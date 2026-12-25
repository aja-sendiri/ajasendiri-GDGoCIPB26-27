import { useCallback, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { FolderIcon, RefreshCwIcon, UploadIcon } from 'lucide-react';
import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { DataTabs, type DataTabItem } from '@/components/custom/data-tabs';
import { PageHeader } from '@/components/custom/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { ChatFileDropOverlay } from '@/features/chat/components/chat-file-drop-overlay';
import { useChatFileDrop } from '@/features/chat/hooks/useChatFileDrop';
import type { ContextFileResource } from '@/features/chat/types/schema';
import { CHAT_ACCEPTED_FILE_TYPES } from '@/features/chat/utils/chat-commands';
import { useWorkspace } from '@/features/workspaces';
import { FilesBanners } from '../components/files-banners';
import { FilesList } from '../components/files-list';
import { FilesPagination } from '../components/files-pagination';
import { FilesToolbar } from '../components/files-toolbar';
import {
  isFilesPageOutOfRange,
  type FilesTypeFilter,
} from '../hooks/files-url-state';
import { useFileActions } from '../hooks/useFileActions';
import { useFilesFeed } from '../hooks/useFilesFeed';
import { useFilesUrlState } from '../hooks/useFilesUrlState';

const SKELETON_ROWS = [0, 1, 2, 3] as const;

const TYPE_TAB_ITEMS: readonly DataTabItem<FilesTypeFilter>[] = [
  { value: 'all', label: 'Semua' },
  { value: 'xlsx', label: 'XLSX' },
  { value: 'pdf', label: 'PDF' },
  { value: 'image', label: 'Gambar' },
  { value: 'zip', label: 'ZIP' },
  { value: 'chat_text', label: 'Teks' },
];

export function FilesPage() {
  const { activeWorkspaceId } = useWorkspace();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previousWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const [pendingDelete, setPendingDelete] = useState<ContextFileResource | null>(null);

  const {
    q,
    type,
    status,
    page,
    limit,
    offset,
    hasActiveFilters,
    setSearchQuery,
    setType,
    setStatus,
    setPage,
    setLimit,
    resetFilters,
  } = useFilesUrlState();

  useLayoutEffect(() => {
    const previousWorkspaceId = previousWorkspaceIdRef.current;
    previousWorkspaceIdRef.current = activeWorkspaceId;
    if (previousWorkspaceId !== activeWorkspaceId) {
      setPendingDelete(null);
    }
    if (
      previousWorkspaceId !== null &&
      activeWorkspaceId !== null &&
      previousWorkspaceId !== activeWorkspaceId &&
      page !== 1
    ) {
      setPage(1);
    }
  }, [activeWorkspaceId, page, setPage]);

  const feed = useFilesFeed({
    activeWorkspaceId,
    type,
    status,
    q,
    limit,
    offset,
  });

  const actions = useFileActions({
    activeWorkspaceId,
    onMutated: feed.refresh,
  });

  const handleSelectedFiles = useCallback(
    (files: File[]) => {
      void actions.uploadFiles(files);
    },
    [actions],
  );

  const { isDraggingFiles, dragHandlers } = useChatFileDrop({
    onFiles: handleSelectedFiles,
    disabled: actions.isUploading || activeWorkspaceId === null,
  });

  function handleUploadClick(): void {
    fileInputRef.current?.click();
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>): void {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    if (files.length > 0) {
      void actions.uploadFiles(files);
    }
  }

  function handleConfirmDelete(): void {
    if (pendingDelete === null) {
      return;
    }
    const target = pendingDelete;
    setPendingDelete(null);
    void actions.deleteFile(target);
  }

  const outOfRange =
    feed.status === 'ready' && isFilesPageOutOfRange(feed.total, page, limit);

  const tabs: readonly DataTabItem<FilesTypeFilter>[] = TYPE_TAB_ITEMS.map((item) =>
    item.value === type && feed.status === 'ready'
      ? { ...item, count: feed.total }
      : item,
  );

  return (
    <div
      className="relative flex min-h-[calc(100vh-8rem)] min-w-0 flex-col gap-6"
      {...dragHandlers}
    >
      <ChatFileDropOverlay fixed visible={isDraggingFiles} label="Lepas file untuk mengunggah" />

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={CHAT_ACCEPTED_FILE_TYPES}
        onChange={handleFileInputChange}
        className="hidden"
        aria-hidden="true"
      />

      <PageHeader
        title="Files"
        description="Kelola dokumen operasional, nota, dan lembar kerja sebagai konteks kerja AI di workspace aktif."
        trailing={
          <Button
            type="button"
            disabled={actions.isUploading || activeWorkspaceId === null}
            onClick={handleUploadClick}
            className="min-h-11 cursor-pointer disabled:cursor-not-allowed sm:min-h-9"
          >
            <UploadIcon data-icon="inline-start" />
            Unggah file
          </Button>
        }
      />

      <FilesBanners
        isUploading={actions.isUploading}
        uploadingCount={actions.uploadingCount}
        actionError={actions.actionError}
        duplicateWarnings={actions.duplicateWarnings}
        onClearActionError={actions.clearActionError}
        onClearDuplicateWarnings={actions.clearDuplicateWarnings}
      />

      <DataTabs value={type} onValueChange={setType} tabs={tabs}>
        <div className="flex min-w-0 flex-col gap-4">
          <FilesToolbar
            searchQuery={q}
            onSearchQueryChange={setSearchQuery}
            statusFilter={status}
            onStatusFilterChange={setStatus}
            hasActiveFilters={hasActiveFilters}
            onResetFilters={resetFilters}
          />

          {feed.status === 'loading' ? (
            <div className="flex flex-col gap-3" aria-label="Memuat daftar file">
              {SKELETON_ROWS.map((index) => (
                <div
                  key={index}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
                >
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ))}
            </div>
          ) : feed.status === 'error' ? (
            <Alert variant="destructive">
              <AlertTitle>Gagal memuat daftar file</AlertTitle>
              <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>{feed.errorMessage ?? 'Terjadi kesalahan saat memuat file.'}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={feed.retry}
                  className="min-h-11 shrink-0 cursor-pointer sm:min-h-8"
                >
                  <RefreshCwIcon data-icon="inline-start" />
                  Coba lagi
                </Button>
              </AlertDescription>
            </Alert>
          ) : outOfRange ? (
            <Empty className="border border-dashed border-border bg-card">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FolderIcon />
                </EmptyMedia>
                <EmptyTitle>Halaman tidak ditemukan</EmptyTitle>
                <EmptyDescription>
                  Nomor halaman melebihi jumlah file yang tersedia saat ini.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPage(1)}
                  className="min-h-11 cursor-pointer sm:min-h-9"
                >
                  Kembali ke halaman 1
                </Button>
              </EmptyContent>
            </Empty>
          ) : feed.items.length === 0 ? (
            <Empty className="border border-dashed border-border bg-card">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FolderIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {hasActiveFilters ? 'File tidak ditemukan' : 'Belum ada file di workspace ini'}
                </EmptyTitle>
                <EmptyDescription>
                  {hasActiveFilters
                    ? 'Tidak ada file yang cocok dengan pencarian atau filter saat ini.'
                    : 'Seret dan lepas file ke halaman ini atau klik Unggah file untuk menambahkan Excel, CSV, PDF, gambar, ZIP, atau teks.'}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                {hasActiveFilters ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetFilters}
                    className="min-h-11 cursor-pointer sm:min-h-9"
                  >
                    Reset filter
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={actions.isUploading || activeWorkspaceId === null}
                    onClick={handleUploadClick}
                    className="min-h-11 cursor-pointer disabled:cursor-not-allowed sm:min-h-9"
                  >
                    <UploadIcon data-icon="inline-start" />
                    Unggah file
                  </Button>
                )}
              </EmptyContent>
            </Empty>
          ) : (
            <div className="flex min-w-0 flex-col gap-4">
              <FilesList
                items={feed.items}
                downloadingId={actions.downloadingId}
                deletingId={actions.deletingId}
                onDownload={(file) => {
                  void actions.downloadFile(file);
                }}
                onRequestDelete={setPendingDelete}
              />
              <FilesPagination
                total={feed.total}
                page={page}
                limit={limit}
                isBusy={feed.isRefreshing}
                onPageChange={setPage}
                onLimitChange={setLimit}
              />
            </div>
          )}
        </div>
      </DataTabs>

      <ConfirmActionDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDelete(null);
          }
        }}
        title="Hapus file?"
        description={
          pendingDelete !== null
            ? `File "${pendingDelete.file_name}" akan dihapus permanen dari workspace ini.`
            : ''
        }
        confirmLabel="Hapus"
        cancelLabel="Batal"
        variant="destructive"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
