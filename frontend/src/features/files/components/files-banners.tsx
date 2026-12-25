import { AlertTriangleIcon, XIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

export interface FilesBannersProps {
  readonly isUploading: boolean;
  readonly uploadingCount: number;
  readonly actionError: string | null;
  readonly duplicateWarnings: readonly string[];
  readonly onClearActionError: () => void;
  readonly onClearDuplicateWarnings: () => void;
}

export function FilesBanners({
  isUploading,
  uploadingCount,
  actionError,
  duplicateWarnings,
  onClearActionError,
  onClearDuplicateWarnings,
}: FilesBannersProps) {
  if (!isUploading && actionError === null && duplicateWarnings.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      {isUploading && (
        <Alert>
          <Spinner className="size-4" />
          <AlertTitle>Mengunggah file...</AlertTitle>
          <AlertDescription className="tabular-nums">
            Sedang memproses {uploadingCount} file tersisa. Mohon tunggu hingga selesai.
          </AlertDescription>
        </Alert>
      )}

      {duplicateWarnings.length > 0 && (
        <Alert className="border-terracotta/30 bg-terracotta-soft text-terracotta-soft-foreground">
          <AlertTriangleIcon className="size-4 text-terracotta" />
          <AlertTitle>Peringatan file duplikat</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <ul className="list-inside list-disc space-y-1 text-sm text-terracotta-soft-foreground/90">
              {duplicateWarnings.map((warning, index) => (
                <li key={`${warning}-${index}`}>{warning}</li>
              ))}
            </ul>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClearDuplicateWarnings}
              aria-label="Tutup peringatan duplikat"
              className="size-11 shrink-0 cursor-pointer self-end sm:size-7 sm:self-start"
            >
              <XIcon className="size-4" />
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {actionError !== null && (
        <Alert variant="destructive">
          <AlertTitle>Tindakan gagal</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>{actionError}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClearActionError}
              aria-label="Tutup pesan kesalahan"
              className="size-11 shrink-0 cursor-pointer self-end sm:size-7 sm:self-center"
            >
              <XIcon className="size-4" />
            </Button>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
