import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { uploadContextFile } from '@/features/chat/api/uploadContextFile';
import type { ContextFileResource } from '@/features/chat/types/schema';
import { validateChatUploadFile } from '@/features/chat/utils/chat-commands';
import { ApiError } from '@/lib/api-client';
import { deleteContextFile } from '../api/deleteContextFile';
import { getContextDownloadUrl, isSafeDownloadUrl } from '../api/getContextDownloadUrl';

export interface UseFileActionsOptions {
  readonly activeWorkspaceId: string | null;
  readonly onMutated: () => void;
}

export interface UseFileActionsResult {
  readonly isUploading: boolean;
  readonly uploadingCount: number;
  readonly downloadingId: string | null;
  readonly deletingId: string | null;
  readonly actionError: string | null;
  readonly duplicateWarnings: readonly string[];
  readonly uploadFiles: (files: readonly File[]) => Promise<void>;
  readonly downloadFile: (file: ContextFileResource) => Promise<void>;
  readonly deleteFile: (file: ContextFileResource) => Promise<boolean>;
  readonly clearActionError: () => void;
  readonly clearDuplicateWarnings: () => void;
}

export function isWorkspaceActionStale(
  originWorkspaceId: string | null,
  originEpoch: number,
  currentWorkspaceId: string | null,
  currentEpoch: number,
): boolean {
  return currentWorkspaceId !== originWorkspaceId || currentEpoch !== originEpoch;
}

function resolveActionError(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim() !== '') {
    return error.message;
  }
  return fallback;
}

function triggerSignedDownload(url: string, fileName: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function useFileActions({
  activeWorkspaceId,
  onMutated,
}: UseFileActionsOptions): UseFileActionsResult {
  const [uploadingCount, setUploadingCount] = useState(0);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [duplicateWarnings, setDuplicateWarnings] = useState<readonly string[]>([]);
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const workspaceEpochRef = useRef(0);

  useLayoutEffect(() => {
    if (activeWorkspaceIdRef.current !== activeWorkspaceId) {
      activeWorkspaceIdRef.current = activeWorkspaceId;
      workspaceEpochRef.current += 1;
      setUploadingCount(0);
      setDownloadingId(null);
      setDeletingId(null);
      setActionError(null);
      setDuplicateWarnings([]);
    }
  }, [activeWorkspaceId]);

  const clearActionError = useCallback(() => {
    setActionError(null);
  }, []);

  const clearDuplicateWarnings = useCallback(() => {
    setDuplicateWarnings([]);
  }, []);

  const uploadFiles = useCallback(
    async (files: readonly File[]) => {
      if (activeWorkspaceId === null || files.length === 0) {
        return;
      }

      const originWorkspaceId = activeWorkspaceId;
      const originEpoch = workspaceEpochRef.current;
      const isStale = () =>
        isWorkspaceActionStale(
          originWorkspaceId,
          originEpoch,
          activeWorkspaceIdRef.current,
          workspaceEpochRef.current,
        );

      setActionError(null);
      setDuplicateWarnings([]);
      const errors: string[] = [];
      const warnings: string[] = [];
      const validFiles: File[] = [];

      for (const file of files) {
        const validationMessage = validateChatUploadFile(file);
        if (validationMessage !== null) {
          errors.push(validationMessage);
        } else {
          validFiles.push(file);
        }
      }

      let uploadedSuccessCount = 0;
      if (validFiles.length > 0) {
        if (isStale()) {
          return;
        }
        setUploadingCount(validFiles.length);
        for (const file of validFiles) {
          if (isStale()) {
            return;
          }
          try {
            const result = await uploadContextFile({
              file,
              workspaceId: originWorkspaceId,
              scope: 'library',
            });
            if (isStale()) {
              return;
            }
            uploadedSuccessCount += 1;
            if (result.is_duplicate && result.duplicate_warning !== null) {
              warnings.push(result.duplicate_warning);
            }
          } catch (error) {
            if (isStale()) {
              return;
            }
            errors.push(resolveActionError(error, `Gagal mengunggah "${file.name}".`));
          } finally {
            if (!isStale()) {
              setUploadingCount((current) => Math.max(0, current - 1));
            }
          }
        }
      }

      if (isStale()) {
        return;
      }

      if (warnings.length > 0) {
        setDuplicateWarnings(warnings);
        toast.warning('File berhasil diunggah dengan peringatan duplikat.');
      } else if (uploadedSuccessCount > 0) {
        toast.success(
          uploadedSuccessCount === 1
            ? '1 file berhasil diunggah.'
            : `${uploadedSuccessCount} file berhasil diunggah.`,
        );
      }

      if (errors.length > 0) {
        const joined = errors.join(' ');
        setActionError(joined);
        toast.error(errors[0] ?? 'Gagal mengunggah file.');
      }

      if (uploadedSuccessCount > 0) {
        onMutated();
      }
    },
    [activeWorkspaceId, onMutated],
  );

  const downloadFile = useCallback(
    async (file: ContextFileResource) => {
      if (activeWorkspaceId === null) {
        return;
      }
      const originWorkspaceId = activeWorkspaceId;
      const originEpoch = workspaceEpochRef.current;
      const isStale = () =>
        isWorkspaceActionStale(
          originWorkspaceId,
          originEpoch,
          activeWorkspaceIdRef.current,
          workspaceEpochRef.current,
        );

      if (file.storage_path === null || file.storage_path.trim() === '') {
        if (isStale()) {
          return;
        }
        const message = 'File ini tidak memiliki objek unduhan.';
        setActionError(message);
        toast.error(message);
        return;
      }

      if (isStale()) {
        return;
      }
      setActionError(null);
      setDownloadingId(file.id);
      try {
        const result = await getContextDownloadUrl({
          id: file.id,
          workspaceId: originWorkspaceId,
        });
        if (isStale()) {
          return;
        }
        if (!isSafeDownloadUrl(result.url, Boolean(import.meta.env?.DEV))) {
          const message = 'Tautan unduhan tidak valid.';
          setActionError(message);
          toast.error(message);
          return;
        }
        triggerSignedDownload(result.url, result.file_name);
      } catch (error) {
        if (isStale()) {
          return;
        }
        const message = resolveActionError(error, `Gagal mengunduh "${file.file_name}".`);
        setActionError(message);
        toast.error(message);
      } finally {
        if (!isStale()) {
          setDownloadingId((current) => (current === file.id ? null : current));
        }
      }
    },
    [activeWorkspaceId],
  );

  const deleteFile = useCallback(
    async (file: ContextFileResource): Promise<boolean> => {
      if (activeWorkspaceId === null) {
        return false;
      }
      const originWorkspaceId = activeWorkspaceId;
      const originEpoch = workspaceEpochRef.current;
      const isStale = () =>
        isWorkspaceActionStale(
          originWorkspaceId,
          originEpoch,
          activeWorkspaceIdRef.current,
          workspaceEpochRef.current,
        );

      if (isStale()) {
        return false;
      }
      setActionError(null);
      setDeletingId(file.id);
      try {
        await deleteContextFile({
          id: file.id,
          workspaceId: originWorkspaceId,
        });
        if (isStale()) {
          return false;
        }
        toast.success(`"${file.file_name}" berhasil dihapus.`);
        onMutated();
        return true;
      } catch (error) {
        if (isStale()) {
          return false;
        }
        const message = resolveActionError(error, `Gagal menghapus "${file.file_name}".`);
        setActionError(message);
        toast.error(message);
        return false;
      } finally {
        if (!isStale()) {
          setDeletingId((current) => (current === file.id ? null : current));
        }
      }
    },
    [activeWorkspaceId, onMutated],
  );

  return {
    isUploading: uploadingCount > 0,
    uploadingCount,
    downloadingId,
    deletingId,
    actionError,
    duplicateWarnings,
    uploadFiles,
    downloadFile,
    deleteFile,
    clearActionError,
    clearDuplicateWarnings,
  };
}
