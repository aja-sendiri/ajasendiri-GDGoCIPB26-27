import {
  DownloadIcon,
  FileArchiveIcon,
  FileImageIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  Trash2Icon,
} from 'lucide-react';
import { StatusBadge } from '@/components/custom/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import type { ContextFileResource, ContextSourceType } from '@/features/chat/types/schema';
import {
  formatFileSize,
  formatFriendlyFileType,
} from '@/features/chat/utils/chat-commands';
import {
  formatFileFullDateTime,
  formatFileRelativeDate,
  getFileStatusBadgeConfig,
} from '../utils/files-formatters';

export interface FilesListProps {
  readonly items: readonly ContextFileResource[];
  readonly downloadingId: string | null;
  readonly deletingId: string | null;
  readonly onDownload: (file: ContextFileResource) => void;
  readonly onRequestDelete: (file: ContextFileResource) => void;
}

function renderSourceIcon(sourceType: ContextSourceType) {
  const iconClass = 'size-4 shrink-0 text-muted-foreground';
  if (sourceType === 'xlsx') {
    return <FileSpreadsheetIcon className={iconClass} aria-hidden="true" />;
  }
  if (sourceType === 'image') {
    return <FileImageIcon className={iconClass} aria-hidden="true" />;
  }
  if (sourceType === 'zip') {
    return <FileArchiveIcon className={iconClass} aria-hidden="true" />;
  }
  return <FileTextIcon className={iconClass} aria-hidden="true" />;
}

export function FilesList({
  items,
  downloadingId,
  deletingId,
  onDownload,
  onRequestDelete,
}: FilesListProps) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-card lg:block">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left text-xs font-medium text-muted-foreground">
              <th className="px-4 py-3 font-medium">Nama file</th>
              <th className="px-4 py-3 font-medium">Tipe</th>
              <th className="px-4 py-3 text-right font-medium">Ukuran</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Diunggah</th>
              <th className="px-4 py-3 text-right font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((file) => {
              const typeLabel = formatFriendlyFileType(file.file_name, file.mime_type);
              const sizeLabel = formatFileSize(file.file_size) || '-';
              const statusConfig = getFileStatusBadgeConfig(file.ai_status);
              const relativeDate = formatFileRelativeDate(file.created_at);
              const fullDate = formatFileFullDateTime(file.created_at);
              const canDownload = file.storage_path !== null && file.storage_path.trim() !== '';
              const isDownloading = downloadingId === file.id;
              const isDeleting = deletingId === file.id;

              return (
                <tr
                  key={file.id}
                  className="transition-colors duration-150 hover:bg-muted/30 motion-reduce:transition-none"
                >
                  <td className="max-w-[280px] px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {renderSourceIcon(file.source_type)}
                      <span
                        title={file.file_name}
                        className="truncate font-medium text-foreground"
                      >
                        {file.file_name}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Badge variant="outline">{typeLabel}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                    {sizeLabel}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <StatusBadge status={statusConfig.status} label={statusConfig.label} />
                  </td>
                  <td
                    title={fullDate || undefined}
                    className="px-4 py-3 whitespace-nowrap text-muted-foreground tabular-nums"
                  >
                    {relativeDate}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!canDownload || isDownloading || isDeleting}
                        title={
                          canDownload
                            ? `Unduh ${file.file_name}`
                            : 'File ini tidak memiliki objek unduhan'
                        }
                        aria-label={`Unduh ${file.file_name}`}
                        onClick={() => onDownload(file)}
                        className="min-h-9 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {isDownloading ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <DownloadIcon data-icon="inline-start" />
                        )}
                        Unduh
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isDeleting || isDownloading}
                        aria-label={`Hapus ${file.file_name}`}
                        onClick={() => onRequestDelete(file)}
                        className="min-h-9 cursor-pointer text-destructive hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed"
                      >
                        {isDeleting ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <Trash2Icon data-icon="inline-start" />
                        )}
                        Hapus
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3 lg:hidden">
        {items.map((file) => {
          const typeLabel = formatFriendlyFileType(file.file_name, file.mime_type);
          const sizeLabel = formatFileSize(file.file_size) || '-';
          const statusConfig = getFileStatusBadgeConfig(file.ai_status);
          const relativeDate = formatFileRelativeDate(file.created_at);
          const fullDate = formatFileFullDateTime(file.created_at);
          const canDownload = file.storage_path !== null && file.storage_path.trim() !== '';
          const isDownloading = downloadingId === file.id;
          const isDeleting = deletingId === file.id;

          return (
            <article
              key={file.id}
              className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4"
            >
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {renderSourceIcon(file.source_type)}
                  <p title={file.file_name} className="truncate text-sm font-medium text-foreground">
                    {file.file_name}
                  </p>
                </div>
                <StatusBadge status={statusConfig.status} label={statusConfig.label} />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                <Badge variant="outline">{typeLabel}</Badge>
                <span>{sizeLabel}</span>
                <span aria-hidden="true">|</span>
                <span title={fullDate || undefined}>{relativeDate}</span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canDownload || isDownloading || isDeleting}
                  aria-label={`Unduh ${file.file_name}`}
                  onClick={() => onDownload(file)}
                  className="min-h-11 flex-1 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isDownloading ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <DownloadIcon data-icon="inline-start" />
                  )}
                  Unduh
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isDeleting || isDownloading}
                  aria-label={`Hapus ${file.file_name}`}
                  onClick={() => onRequestDelete(file)}
                  className="min-h-11 flex-1 cursor-pointer text-destructive hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed"
                >
                  {isDeleting ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Trash2Icon data-icon="inline-start" />
                  )}
                  Hapus
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
