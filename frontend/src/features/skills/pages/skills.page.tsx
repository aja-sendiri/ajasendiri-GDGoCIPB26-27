import { useCallback, useMemo, useRef, useState } from 'react';
import { PlusIcon } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { DataTabs, type DataTabItem } from '@/components/custom/data-tabs';
import { PageHeader } from '@/components/custom/page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SkillCard } from '@/features/skills/components/skill-card';
import { SkillDetailSheet } from '@/features/skills/components/skill-detail-sheet';
import { SkillFormDialog } from '@/features/skills/components/skill-form-dialog';
import { SkillRowMobile } from '@/features/skills/components/skill-row-mobile';
import {
  SkillsEmptyState,
  SkillsLoadingSkeleton,
} from '@/features/skills/components/skills-list-states';
import { SkillsToolbar } from '@/features/skills/components/skills-toolbar';
import type { SkillFormMode } from '@/features/skills/hooks/useSkillFormDialog';
import { useSkills, type SaveSkillResult } from '@/features/skills/hooks/useSkills';
import { useSkillsUrlState } from '@/features/skills/hooks/useSkillsUrlState';
import type {
  CreateSkillPayload,
  SkillResource,
  UpdateSkillPayload,
} from '@/features/skills/types/schema';
import {
  countSkillsByStatus,
  filterSkills,
  type SkillStatusFilter,
} from '@/features/skills/utils/skill-filters';
import { useWorkspace } from '@/features/workspaces';

export function SkillsPage() {
  const navigate = useNavigate();
  const { activeWorkspaceId } = useWorkspace();
  const {
    items,
    showSkeleton,
    isRefreshing,
    loadError,
    togglingIds,
    retryLoad,
    saveSkill,
    inlineUpdateSkill,
    toggleSkillEnabled,
    removeSkill,
  } = useSkills(activeWorkspaceId);

  const {
    searchQuery,
    statusFilter,
    hasActiveFilter,
    setSearchQuery,
    setStatusFilter,
    resetFilters,
  } = useSkillsUrlState();
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<SkillFormMode>('create');
  const [editingSkill, setEditingSkill] = useState<SkillResource | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [inlineSavingCount, setInlineSavingCount] = useState(0);
  const isInlineSaving = inlineSavingCount > 0;
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SkillResource | null>(null);
  const [prevWorkspaceId, setPrevWorkspaceId] = useState<string | null>(activeWorkspaceId);
  const saveSessionRef = useRef(0);

  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setSelectedSkillId(null);
    setFormOpen(false);
    setEditingSkill(null);
    setFormError(null);
    setIsSaving(false);
    setInlineSavingCount(0);
    setDeleteTarget(null);
  }

  const statusCounts = useMemo(() => countSkillsByStatus(items), [items]);
  const filterTabs = useMemo<readonly DataTabItem<SkillStatusFilter>[]>(
    () => [
      { value: 'all', label: 'Semua', count: statusCounts.all },
      { value: 'enabled', label: 'Aktif', count: statusCounts.enabled },
      { value: 'disabled', label: 'Nonaktif', count: statusCounts.disabled },
    ],
    [statusCounts],
  );

  const filteredItems = useMemo(
    () => filterSkills(items, { statusFilter, searchQuery }),
    [items, searchQuery, statusFilter],
  );

  const selectedSkill = useMemo(
    () =>
      selectedSkillId !== null
        ? (items.find((item) => item.id === selectedSkillId) ?? null)
        : null,
    [items, selectedSkillId],
  );

  const showEmptyState =
    filteredItems.length === 0 && !(loadError !== null && items.length === 0);

  const openCreateDialog = useCallback(() => {
    saveSessionRef.current += 1;
    setFormMode('create');
    setEditingSkill(null);
    setFormError(null);
    setFormOpen(true);
  }, []);

  const handleDeleteRequest = useCallback((skill: SkillResource) => {
    setSelectedSkillId(null);
    setDeleteTarget(skill);
  }, []);

  const handleSave = useCallback(
    async (payload: CreateSkillPayload) => {
      const sessionId = saveSessionRef.current;
      setIsSaving(true);
      setFormError(null);
      const result = await saveSkill({ mode: formMode, editingSkill, payload });
      if (result.stale || saveSessionRef.current !== sessionId) {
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

  const handleInlineUpdate = useCallback(
    async (
      target: SkillResource,
      patch: UpdateSkillPayload,
    ): Promise<SaveSkillResult> => {
      setInlineSavingCount((count) => count + 1);
      const result = await inlineUpdateSkill(target, patch);
      setInlineSavingCount((count) => Math.max(0, count - 1));
      const nextSkill = result.updated;
      if (!result.stale && result.ok && nextSkill !== undefined) {
        setSelectedSkillId((current) =>
          current === target.id ? nextSkill.id : current,
        );
      }
      return result;
    },
    [inlineUpdateSkill],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (deleteTarget === null) {
      return;
    }
    const target = deleteTarget;
    setDeleteTarget(null);
    await removeSkill(target);
  }, [deleteTarget, removeSkill]);

  const handleUseInChat = useCallback(() => {
    setSelectedSkillId(null);
    navigate('/chat');
  }, [navigate]);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title="Skills"
        description="Kelola instruksi bawaan dan kustom untuk dipanggil sebagai perintah"
        trailing={
          <Button
            type="button"
            disabled={activeWorkspaceId === null || showSkeleton}
            onClick={openCreateDialog}
            className="min-h-11 cursor-pointer disabled:pointer-events-auto disabled:cursor-not-allowed sm:min-h-9"
          >
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah skill
          </Button>
        }
      />

      <DataTabs value={statusFilter} onValueChange={setStatusFilter} tabs={filterTabs}>
        <div className="flex min-w-0 flex-col gap-4">
          <SkillsToolbar
            searchQuery={searchQuery}
            hasActiveFilter={hasActiveFilter}
            isRefreshDisabled={activeWorkspaceId === null || showSkeleton || isRefreshing}
            isRefreshing={isRefreshing}
            onSearchChange={setSearchQuery}
            onResetFilters={resetFilters}
            onRefresh={retryLoad}
          />

          {loadError !== null && !showSkeleton ? (
            <Alert
              variant="destructive"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-destructive/30 bg-destructive/10 px-4 py-3"
            >
              <AlertDescription className="text-red-800 dark:text-red-200">
                {loadError}
              </AlertDescription>
              {activeWorkspaceId !== null ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={retryLoad}
                  className="min-h-11 cursor-pointer sm:min-h-9"
                >
                  Coba lagi
                </Button>
              ) : null}
            </Alert>
          ) : null}

          {showSkeleton ? (
            <SkillsLoadingSkeleton />
          ) : showEmptyState ? (
            <SkillsEmptyState
              hasActiveFilter={hasActiveFilter}
              onResetFilters={resetFilters}
            />
          ) : filteredItems.length > 0 ? (
            <>
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card md:hidden">
                {filteredItems.map((skill) => (
                  <SkillRowMobile
                    key={skill.id}
                    skill={skill}
                    isToggling={togglingIds.has(skill.id)}
                    onSelect={(target) => setSelectedSkillId(target.id)}
                    onToggleEnabled={(target, checked) => {
                      void toggleSkillEnabled(target, checked);
                    }}
                  />
                ))}
              </div>

              <div className="hidden grid-cols-2 gap-4 md:grid lg:grid-cols-3">
                {filteredItems.map((skill) => (
                  <SkillCard
                    key={skill.id}
                    skill={skill}
                    isToggling={togglingIds.has(skill.id)}
                    onSelect={(target) => setSelectedSkillId(target.id)}
                    onToggleEnabled={(target, checked) => {
                      void toggleSkillEnabled(target, checked);
                    }}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>
      </DataTabs>

      <SkillDetailSheet
        skill={selectedSkill}
        allSkills={items}
        isSaving={isInlineSaving}
        isToggling={selectedSkill !== null && togglingIds.has(selectedSkill.id)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedSkillId(null);
          }
        }}
        onInlineUpdate={handleInlineUpdate}
        onToggleEnabled={(target, checked) => {
          void toggleSkillEnabled(target, checked);
        }}
        onUseInChat={handleUseInChat}
        onDelete={handleDeleteRequest}
      />

      <SkillFormDialog
        open={formOpen}
        mode={formMode}
        initialSkill={editingSkill}
        existingSkills={items}
        isSaving={isSaving}
        serverError={formError}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && isSaving) {
            return;
          }
          setFormOpen(nextOpen);
          if (!nextOpen) {
            saveSessionRef.current += 1;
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
        title="Hapus skill?"
        description={
          deleteTarget !== null
            ? `Skill "${deleteTarget.name}" (/${deleteTarget.slug}) akan dihapus dari workspace ini. Jika ini adalah penyesuaian skill bawaan, nilainya akan kembali ke pengaturan awal.`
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
