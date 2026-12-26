import { useCallback, useRef } from 'react';
import { XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { SkillDetailBody } from '@/features/skills/components/skill-detail-body';
import type { SaveSkillResult } from '@/features/skills/hooks/useSkills';
import type { SkillResource, UpdateSkillPayload } from '@/features/skills/types/schema';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export { SkillDetailBody, type SkillDetailBodyProps } from '@/features/skills/components/skill-detail-body';

export interface SkillDetailSheetProps {
  readonly skill: SkillResource | null;
  readonly allSkills: readonly SkillResource[];
  readonly isSaving: boolean;
  readonly isToggling: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onInlineUpdate: (
    skill: SkillResource,
    patch: UpdateSkillPayload,
  ) => Promise<SaveSkillResult>;
  readonly onToggleEnabled: (skill: SkillResource, nextEnabled: boolean) => void;
  readonly onUseInChat: () => void;
  readonly onDelete: (skill: SkillResource) => void;
}

export function SkillDetailSheet({
  skill,
  allSkills,
  isSaving,
  isToggling,
  onOpenChange,
  onInlineUpdate,
  onToggleEnabled,
  onUseInChat,
  onDelete,
}: SkillDetailSheetProps) {
  const isMobile = useIsMobile();
  const activeInlineFieldsRef = useRef<Set<'name' | 'slug'>>(new Set());

  const handleInlineEditingChange = useCallback(
    (field: 'name' | 'slug', editing: boolean) => {
      if (editing) {
        activeInlineFieldsRef.current.add(field);
      } else {
        activeInlineFieldsRef.current.delete(field);
      }
    },
    [],
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSaving) {
      return;
    }
    if (!nextOpen) {
      activeInlineFieldsRef.current.clear();
    }
    onOpenChange(nextOpen);
  };

  return (
    <Sheet open={skill !== null} onOpenChange={handleOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        showCloseButton={false}
        onEscapeKeyDown={(event) => {
          if (isSaving || activeInlineFieldsRef.current.size > 0) {
            event.preventDefault();
          }
        }}
        onInteractOutside={(event) => {
          if (isSaving) {
            event.preventDefault();
          }
        }}
        className={cn(
          'flex flex-col gap-0 p-0',
          isMobile
            ? 'max-h-[90dvh] rounded-t-2xl border-t border-border'
            : 'h-full w-full sm:max-w-md',
        )}
      >
        {isMobile ? (
          <div
            aria-hidden="true"
            className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-muted"
          />
        ) : null}

        <SheetHeader className="flex shrink-0 flex-row items-center justify-between gap-2 border-b border-border/60 px-5 py-2.5">
          <SheetTitle className="text-sm font-medium text-muted-foreground">
            Detail Skill
          </SheetTitle>
          <SheetDescription className="sr-only">
            {skill !== null ? `Rincian dan instruksi untuk ${skill.name}` : 'Rincian skill'}
          </SheetDescription>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isSaving}
            aria-label="Tutup"
            onClick={() => handleOpenChange(false)}
            className="size-11 shrink-0 cursor-pointer disabled:pointer-events-auto disabled:cursor-not-allowed sm:size-9"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        </SheetHeader>

        {skill !== null ? (
          <SkillDetailBody
            skill={skill}
            allSkills={allSkills}
            isSaving={isSaving}
            isToggling={isToggling}
            onInlineUpdate={onInlineUpdate}
            onToggleEnabled={onToggleEnabled}
            onUseInChat={onUseInChat}
            onDelete={onDelete}
            onInlineEditingChange={handleInlineEditingChange}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
