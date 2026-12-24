import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { CheckIcon, XIcon } from 'lucide-react';
import { Link } from 'react-router';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { HeaderBreadcrumbDetail } from '@/layouts/header-breadcrumb-context';

export interface HeaderBreadcrumbProps {
  readonly pageTitle: string;
  readonly detail: HeaderBreadcrumbDetail | null;
}

const MAX_TITLE_LENGTH = 100;

export function HeaderBreadcrumb({ pageTitle, detail }: HeaderBreadcrumbProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prevLabel, setPrevLabel] = useState<string | null>(detail?.label ?? null);

  const currentLabel = detail?.label ?? null;
  if (prevLabel !== currentLabel) {
    setPrevLabel(currentLabel);
    if (editing && !saving) {
      setEditing(false);
      setErrorMessage(null);
    }
  }

  const startEditing = () => {
    if (detail?.onRename === undefined || saving) {
      return;
    }
    setDraft(detail.label);
    setErrorMessage(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    if (saving) {
      return;
    }
    setEditing(false);
    setErrorMessage(null);
  };

  const submitRename = async () => {
    if (detail?.onRename === undefined || saving) {
      return;
    }
    const trimmed = draft.trim();
    if (trimmed === '') {
      setErrorMessage('Judul tidak boleh kosong.');
      return;
    }
    if (trimmed === detail.label) {
      setEditing(false);
      setErrorMessage(null);
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      await detail.onRename(trimmed);
      setEditing(false);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error && err.message.trim() !== ''
          ? err.message
          : 'Gagal mengubah judul.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitRename();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
    }
  };

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {detail !== null ? (
          <>
            <BreadcrumbItem className="shrink-0">
              <BreadcrumbLink asChild>
                <Link to={detail.parentTo}>{pageTitle}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0">
              {editing ? (
                <div className="absolute inset-x-0 top-0 z-30 flex h-14 items-center rounded-2xl bg-card px-3 sm:relative sm:inset-auto sm:z-auto sm:h-auto sm:rounded-none sm:bg-transparent sm:p-0">
                  <form
                    onSubmit={handleFormSubmit}
                    className="flex w-full min-w-0 items-center gap-1.5 sm:gap-1"
                  >
                    <Input
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={handleKeyDown}
                      maxLength={MAX_TITLE_LENGTH}
                      disabled={saving}
                      autoFocus
                      aria-label="Ubah judul percakapan"
                      className="h-9 min-w-0 flex-1 text-base sm:h-7 sm:w-64 sm:flex-none sm:text-sm"
                    />
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon"
                      disabled={saving || draft.trim() === ''}
                      aria-label="Simpan judul"
                      className="size-10 shrink-0 cursor-pointer rounded-lg text-primary hover:bg-primary/15 hover:text-primary disabled:cursor-not-allowed sm:size-7"
                    >
                      <CheckIcon className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={saving}
                      onClick={cancelEditing}
                      aria-label="Batal ubah judul"
                      className="size-10 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed sm:size-7"
                    >
                      <XIcon className="size-4" aria-hidden="true" />
                    </Button>
                  </form>
                  {errorMessage !== null ? (
                    <span
                      role="alert"
                      className="absolute top-full right-3 left-3 z-40 mt-1 rounded-md border border-destructive/30 bg-popover px-2.5 py-1.5 text-xs font-medium text-destructive shadow-sm sm:right-auto sm:left-0 sm:max-w-sm sm:py-1"
                    >
                      {errorMessage}
                    </span>
                  ) : null}
                </div>
              ) : (
                <BreadcrumbPage
                  onDoubleClick={detail.onRename !== undefined ? startEditing : undefined}
                  title={
                    detail.onRename !== undefined
                      ? 'Klik dua kali untuk ubah judul'
                      : undefined
                  }
                  className={
                    detail.onRename !== undefined
                      ? 'max-w-[16rem] cursor-text truncate rounded-sm px-1 py-0.5 hover:bg-muted/70 sm:max-w-[24rem]'
                      : 'max-w-[16rem] truncate sm:max-w-[24rem]'
                  }
                >
                  {detail.label}
                </BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </>
        ) : (
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage className="truncate">{pageTitle}</BreadcrumbPage>
          </BreadcrumbItem>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
