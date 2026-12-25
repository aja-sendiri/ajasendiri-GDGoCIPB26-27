import { useCallback, useMemo, useState } from 'react';
import { PlusIcon, SearchIcon, SparklesIcon, XIcon } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { PageHeader } from '@/components/custom/page-header';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspace } from '@/features/workspaces';
import { cn } from '@/lib/utils';
import { SkillCard } from '../components/skill-card';
import { SkillFormDialog, type SkillFormMode } from '../components/skill-form-dialog';
import { useSkills } from '../hooks/useSkills';
import type { CreateSkillPayload, SkillResource } from '../types/schema';

type SkillFilter = 'all' | 'builtin' | 'custom';

const FILTER_OPTIONS: readonly { readonly id: SkillFilter; readonly label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'builtin', label: 'Bawaan' },
  { id: 'custom', label: 'Kustom' },
];

export function SkillsPage() {
  const navigate = useNavigate();
  const { activeWorkspaceId } = useWorkspace();
  const { items, showSkeleton, loadError, retryLoad, saveSkill, removeSkill } =
    useSkills(activeWorkspaceId);

  const [filter, setFilter] = useState<SkillFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<SkillFormMode>('create');
  const [editingSkill, setEditingSkill] = useState<SkillResource | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SkillResource | null>(null);
  const [prevWorkspaceId, setPrevWorkspaceId] = useState<string | null>(activeWorkspaceId);

  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setFormOpen(false);
    setEditingSkill(null);
    setFormError(null);
    setIsSaving(false);
    setDeleteTarget(null);
  }

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'builtin' && !item.is_builtin) {
        return false;
      }
      if (filter === 'custom' && item.is_builtin) {
        return false;
      }
      if (query === '') {
        return true;
      }
      return (
        item.name.toLowerCase().includes(query) ||
        item.slug.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query)
      );
    });
  }, [filter, items, searchQuery]);

  const openCreateDialog = useCallback(() => {
    setFormMode('create');
    setEditingSkill(null);
    setFormError(null);
    setFormOpen(true);
  }, []);

  const openDuplicateDialog = useCallback((skill: SkillResource) => {
    setFormMode('duplicate');
    setEditingSkill(skill);
    setFormError(null);
    setFormOpen(true);
  }, []);

  const openEditDialog = useCallback((skill: SkillResource) => {
    setFormMode('edit');
    setEditingSkill(skill);
    setFormError(null);
    setFormOpen(true);
  }, []);

  const handleSave = useCallback(
    async (payload: CreateSkillPayload) => {
      setIsSaving(true);
      setFormError(null);
      const result = await saveSkill({ mode: formMode, editingSkill, payload });
      if (result.stale) {
        return;
      }
      setIsSaving(false);
      if (result.ok) {
        setFormOpen(false);
      } else {
        setFormError(result.error);
      }
    },
    [editingSkill, formMode, saveSkill],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (deleteTarget === null) {
      return;
    }
    const target = deleteTarget;
    setDeleteTarget(null);
    await removeSkill(target);
  }, [deleteTarget, removeSkill]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader
        title="Skills"
        description="Kelola instruksi bawaan dan kustom untuk dipanggil sebagai perintah / di Chat AI pada workspace ini."
        trailing={
          <Button
            type="button"
            disabled={activeWorkspaceId === null}
            onClick={openCreateDialog}
            className="min-h-11 sm:min-h-9"
          >
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah skill
          </Button>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter skill"
          className="flex flex-wrap items-center gap-1.5"
        >
          {FILTER_OPTIONS.map((option) => {
            const active = filter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(option.id)}
                className={cn(
                  'min-h-11 cursor-pointer rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:max-w-xs">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari nama atau slug skill..."
            aria-label="Cari skill"
            className="min-h-11 cursor-text pr-12 pl-9 sm:min-h-9 sm:pr-9"
          />
          {searchQuery !== '' ? (
            <button
              type="button"
              aria-label="Bersihkan pencarian"
              onClick={() => setSearchQuery('')}
              className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground sm:right-1.5 sm:size-7"
            >
              <XIcon className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {loadError !== null && !showSkeleton ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <span>{loadError}</span>
          {activeWorkspaceId !== null ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={retryLoad}
              className="min-h-11 sm:min-h-9"
            >
              Coba lagi
            </Button>
          ) : null}
        </div>
      ) : null}

      {showSkeleton ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div
              key={index}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-lg" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
              </div>
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-9 w-36" />
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <Empty className="rounded-xl border border-dashed border-border bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SparklesIcon className="size-5" aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {searchQuery !== '' || filter !== 'all'
                ? 'Tidak ada skill yang cocok'
                : 'Belum ada skill kustom'}
            </EmptyTitle>
            <EmptyDescription>
              {searchQuery !== '' || filter !== 'all'
                ? 'Coba ubah filter atau kata kunci pencarian.'
                : 'Tambahkan skill pertama untuk memandu respons Artha AI di workspace ini.'}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((skill) => (
            <SkillCard
              key={skill.id}
              skill={skill}
              onUseInChat={() => navigate('/chat')}
              onDuplicate={openDuplicateDialog}
              onEdit={openEditDialog}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      <SkillFormDialog
        open={formOpen}
        mode={formMode}
        initialSkill={editingSkill}
        isSaving={isSaving}
        serverError={formError}
        onOpenChange={(nextOpen) => {
          setFormOpen(nextOpen);
          if (!nextOpen) {
            setFormError(null);
          }
        }}
        onSubmit={handleSave}
      />

      <ConfirmActionDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="Hapus skill kustom?"
        description={
          deleteTarget !== null
            ? `Skill "${deleteTarget.name}" (/${deleteTarget.slug}) akan dihapus dari workspace ini.`
            : ''
        }
        confirmLabel="Hapus skill"
        variant="destructive"
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </div>
  );
}
