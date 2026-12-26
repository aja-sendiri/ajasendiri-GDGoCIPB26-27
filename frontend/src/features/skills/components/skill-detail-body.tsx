import { useState } from 'react';
import { MessageSquareIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { SkillIcon } from '@/features/skills/components/skill-icon';
import { SkillInlineField } from '@/features/skills/components/skill-inline-field';
import type { SaveSkillResult } from '@/features/skills/hooks/useSkills';
import {
  SKILL_DESCRIPTION_MAX,
  SKILL_INSTRUCTIONS_MAX,
  SKILL_NAME_MAX,
  SKILL_NAME_MIN,
  SKILL_SLUG_MAX,
  SKILL_SLUG_MIN,
  SKILL_SLUG_REGEX,
  type SkillResource,
  type UpdateSkillPayload,
} from '@/features/skills/types/schema';
import { isSkillSlugTaken } from '@/features/skills/utils/skill-filters';
import { cn } from '@/lib/utils';

export interface SkillDetailBodyProps {
  readonly skill: SkillResource;
  readonly allSkills: readonly SkillResource[];
  readonly isSaving: boolean;
  readonly isToggling: boolean;
  readonly onInlineUpdate: (
    skill: SkillResource,
    patch: UpdateSkillPayload,
  ) => Promise<SaveSkillResult>;
  readonly onToggleEnabled: (skill: SkillResource, nextEnabled: boolean) => void;
  readonly onUseInChat: () => void;
  readonly onDelete: (skill: SkillResource) => void;
  readonly onInlineEditingChange?: (field: 'name' | 'slug', editing: boolean) => void;
}

export function SkillDetailBody({
  skill,
  allSkills,
  isSaving,
  isToggling,
  onInlineUpdate,
  onToggleEnabled,
  onUseInChat,
  onDelete,
  onInlineEditingChange,
}: SkillDetailBodyProps) {
  const [descriptionDraft, setDescriptionDraft] = useState(skill.description);
  const [instructionsDraft, setInstructionsDraft] = useState(skill.instructions);
  const [contentError, setContentError] = useState<string | null>(null);
  const [prevSkillId, setPrevSkillId] = useState(skill.id);
  const [prevDescription, setPrevDescription] = useState(skill.description);
  const [prevInstructions, setPrevInstructions] = useState(skill.instructions);

  if (prevSkillId !== skill.id) {
    setPrevSkillId(skill.id);
    setContentError(null);
  }
  if (prevDescription !== skill.description) {
    setPrevDescription(skill.description);
    setDescriptionDraft(skill.description);
  }
  if (prevInstructions !== skill.instructions) {
    setPrevInstructions(skill.instructions);
    setInstructionsDraft(skill.instructions);
  }

  const trimmedDescription = descriptionDraft.trim();
  const trimmedInstructions = instructionsDraft.trim();
  const isContentDirty =
    trimmedDescription !== skill.description ||
    trimmedInstructions !== skill.instructions;

  const validateName = (draft: string): string | null => {
    if (draft.length < SKILL_NAME_MIN || draft.length > SKILL_NAME_MAX) {
      return `Nama skill harus antara ${SKILL_NAME_MIN} sampai ${SKILL_NAME_MAX} karakter.`;
    }
    return null;
  };

  const validateSlug = (draft: string): string | null => {
    if (
      draft.length < SKILL_SLUG_MIN ||
      draft.length > SKILL_SLUG_MAX ||
      !SKILL_SLUG_REGEX.test(draft)
    ) {
      return 'Perintah harus 2 sampai 40 karakter huruf kecil, angka, atau tanda hubung.';
    }
    if (isSkillSlugTaken(allSkills, draft, skill.id)) {
      return 'Skill sudah ada.';
    }
    return null;
  };

  const handleSaveContent = async () => {
    if (isSaving) {
      return;
    }
    if (trimmedDescription.length > SKILL_DESCRIPTION_MAX) {
      setContentError(`Deskripsi maksimal ${SKILL_DESCRIPTION_MAX} karakter.`);
      return;
    }
    if (
      trimmedInstructions.length === 0 ||
      trimmedInstructions.length > SKILL_INSTRUCTIONS_MAX
    ) {
      setContentError(`Instruksi harus antara 1 sampai ${SKILL_INSTRUCTIONS_MAX} karakter.`);
      return;
    }
    setContentError(null);
    const result = await onInlineUpdate(skill, {
      description: trimmedDescription,
      instructions: trimmedInstructions,
    });
    if (!result.stale && !result.ok) {
      setContentError(result.error);
    }
  };

  const handleResetContent = () => {
    setDescriptionDraft(skill.description);
    setInstructionsDraft(skill.instructions);
    setContentError(null);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-accent text-accent-foreground">
            <SkillIcon name={skill.icon} className="size-5" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <SkillInlineField
                value={skill.name}
                editAriaLabel="Ubah nama skill"
                inputAriaLabel="Nama skill"
                maxLength={SKILL_NAME_MAX}
                disabled={isSaving}
                textClassName="font-heading text-lg font-semibold leading-snug text-foreground"
                inputClassName="text-base font-semibold sm:text-sm"
                validate={validateName}
                onEditingChange={(editing) => onInlineEditingChange?.('name', editing)}
                onCommit={async (nextName) => {
                  const res = await onInlineUpdate(skill, { name: nextName });
                  return res.ok || res.stale ? null : res.error;
                }}
              />
            </div>
            <SkillInlineField
              value={skill.slug}
              displayPrefix="/"
              lowercase
              editAriaLabel="Ubah perintah skill"
              inputAriaLabel="Perintah skill"
              maxLength={SKILL_SLUG_MAX}
              disabled={isSaving}
              textClassName="text-sm font-medium text-muted-foreground"
              inputClassName="text-sm"
              validate={validateSlug}
              onEditingChange={(editing) => onInlineEditingChange?.('slug', editing)}
              onCommit={async (nextSlug) => {
                const res = await onInlineUpdate(skill, { slug: nextSlug });
                return res.ok || res.stale ? null : res.error;
              }}
            />
          </div>
        </div>

        <div className="grid gap-1.5">
          <label
            htmlFor={`detail-description-${skill.id}`}
            className="text-xs font-medium text-muted-foreground"
          >
            Deskripsi
          </label>
          <Input
            id={`detail-description-${skill.id}`}
            value={descriptionDraft}
            maxLength={SKILL_DESCRIPTION_MAX}
            disabled={isSaving}
            placeholder="Ringkas kapan skill ini digunakan."
            onChange={(event) => {
              setDescriptionDraft(event.target.value);
              setContentError(null);
            }}
            className="min-h-11 cursor-text disabled:cursor-not-allowed sm:min-h-9"
          />
        </div>

        {!skill.is_builtin ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/35 px-4 py-3">
            <div className="min-w-0">
              <label
                htmlFor={`detail-toggle-${skill.id}`}
                className="text-sm font-medium text-foreground"
              >
                Aktif di Chat AI
              </label>
              <p className="text-xs text-muted-foreground">
                Muncul pada saran perintah &quot;/&quot;.
              </p>
            </div>
            <Switch
              id={`detail-toggle-${skill.id}`}
              checked={skill.is_enabled}
              disabled={isToggling}
              onCheckedChange={(checked) => onToggleEnabled(skill, checked)}
              className="disabled:cursor-not-allowed"
            />
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`detail-instructions-${skill.id}`}
              className="text-xs font-medium text-muted-foreground"
            >
              Instruksi
            </label>
            <span className="text-xs tabular-nums text-muted-foreground">
              {instructionsDraft.length}/{SKILL_INSTRUCTIONS_MAX}
            </span>
          </div>
          <Textarea
            id={`detail-instructions-${skill.id}`}
            value={instructionsDraft}
            maxLength={SKILL_INSTRUCTIONS_MAX}
            disabled={isSaving}
            rows={6}
            placeholder="Tulis panduan kerja untuk Artha AI."
            onChange={(event) => {
              setInstructionsDraft(event.target.value);
              setContentError(null);
            }}
            className="resize-y leading-relaxed disabled:cursor-not-allowed"
          />
        </div>

        {contentError !== null ? (
          <p role="alert" className="text-xs font-medium text-red-800 dark:text-red-200">
            {contentError}
          </p>
        ) : null}

        <div
          aria-hidden={!isContentDirty}
          inert={!isContentDirty}
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-in-out motion-reduce:transition-none',
            isContentDirty ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden p-1">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={handleResetContent}
                className="min-h-11 cursor-pointer disabled:pointer-events-auto disabled:cursor-not-allowed sm:min-h-9"
              >
                Batal
              </Button>
              <Button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveContent()}
                className="min-h-11 cursor-pointer disabled:pointer-events-auto disabled:cursor-not-allowed sm:min-h-9"
              >
                {isSaving ? 'Menyimpan...' : 'Simpan'}
              </Button>
            </div>
          </div>
        </div>

        {!skill.is_enabled ? (
          <p className="text-xs text-muted-foreground">
            Aktifkan skill ini terlebih dahulu untuk memakainya di Chat AI.
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-col gap-2 border-t border-border bg-popover px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button
          type="button"
          disabled={!skill.is_enabled}
          onClick={onUseInChat}
          className="min-h-11 w-full cursor-pointer disabled:pointer-events-auto disabled:cursor-not-allowed sm:min-h-9"
        >
          <MessageSquareIcon className="size-4" aria-hidden="true" />
          Gunakan di Chat
        </Button>

        {!skill.is_builtin ? (
          <Button
            type="button"
            variant="destructive"
            disabled={isSaving}
            onClick={() => onDelete(skill)}
            className="min-h-11 w-full cursor-pointer text-red-800 hover:bg-destructive/15 disabled:pointer-events-auto disabled:cursor-not-allowed dark:text-red-200 dark:hover:bg-destructive/25 sm:min-h-9"
          >
            <Trash2Icon className="size-4" aria-hidden="true" />
            Hapus
          </Button>
        ) : null}
      </div>
    </div>
  );
}
