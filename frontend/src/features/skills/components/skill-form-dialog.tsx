import { XIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { SkillIcon } from '@/features/skills/components/skill-icon';
import { SKILL_ICON_META } from '@/features/skills/components/skill-icon-meta';
import {
  useSkillFormDialog,
  type SkillFormMode,
} from '@/features/skills/hooks/useSkillFormDialog';
import {
  SKILL_DESCRIPTION_MAX,
  SKILL_ICON_ALLOWLIST,
  SKILL_INSTRUCTIONS_MAX,
  SKILL_NAME_MAX,
  SKILL_SLUG_MAX,
  type CreateSkillPayload,
  type SkillResource,
} from '@/features/skills/types/schema';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export type { SkillFormMode } from '@/features/skills/hooks/useSkillFormDialog';

export interface SkillFormDialogProps {
  readonly open: boolean;
  readonly mode: SkillFormMode;
  readonly initialSkill: SkillResource | null;
  readonly existingSkills: readonly SkillResource[];
  readonly isSaving: boolean;
  readonly serverError: string | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (payload: CreateSkillPayload) => Promise<void>;
}

export function SkillFormDialog({
  open,
  mode,
  initialSkill,
  existingSkills,
  isSaving,
  serverError,
  onOpenChange,
  onSubmit,
}: SkillFormDialogProps) {
  const isMobile = useIsMobile();
  const formKey = `${mode}:${initialSkill?.id ?? 'new'}:${open ? 'open' : 'closed'}`;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSaving) {
      return;
    }
    onOpenChange(nextOpen);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        showCloseButton={false}
        onEscapeKeyDown={(event) => {
          if (isSaving) {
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
            ? 'max-h-[92dvh] rounded-t-2xl border-t border-border'
            : 'h-full w-full sm:max-w-lg',
        )}
      >
        {isMobile ? (
          <div
            aria-hidden="true"
            className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-muted"
          />
        ) : null}
        <SkillFormInner
          key={formKey}
          mode={mode}
          initialSkill={initialSkill}
          existingSkills={existingSkills}
          isSaving={isSaving}
          serverError={serverError}
          onCancel={() => handleOpenChange(false)}
          onSubmit={onSubmit}
        />
      </SheetContent>
    </Sheet>
  );
}

interface SkillFormInnerProps {
  readonly mode: SkillFormMode;
  readonly initialSkill: SkillResource | null;
  readonly existingSkills: readonly SkillResource[];
  readonly isSaving: boolean;
  readonly serverError: string | null;
  readonly onCancel: () => void;
  readonly onSubmit: (payload: CreateSkillPayload) => Promise<void>;
}

function SkillFormInner({
  mode,
  initialSkill,
  existingSkills,
  isSaving,
  serverError,
  onCancel,
  onSubmit,
}: SkillFormInnerProps) {
  const form = useSkillFormDialog({
    mode,
    initialSkill,
    existingSkills,
    isSaving,
    serverError,
    onSubmit,
  });

  return (
    <form
      onSubmit={(event) => void form.handleSubmit(event)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <SheetHeader className="flex shrink-0 flex-row items-start justify-between gap-3 border-b border-border/60 px-5 py-3.5">
        <div className="min-w-0 flex-1">
          <SheetTitle>{form.title}</SheetTitle>
          <SheetDescription>{form.descriptionText}</SheetDescription>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={isSaving}
          aria-label="Tutup"
          onClick={onCancel}
          className="size-11 shrink-0 cursor-pointer disabled:pointer-events-auto disabled:cursor-not-allowed sm:size-9"
        >
          <XIcon className="size-4" aria-hidden="true" />
        </Button>
      </SheetHeader>

      <div className="grid flex-1 gap-4 overflow-y-auto px-5 py-4">
        {form.activeError !== null ? (
          <Alert
            variant="destructive"
            className="border-destructive/30 bg-destructive/10 px-3 py-2"
          >
            <AlertDescription className="text-xs font-medium text-red-800 dark:text-red-200">
              {form.activeError}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-1.5">
          <label htmlFor="skill-name" className="text-sm font-medium text-foreground">
            Nama skill
          </label>
          <Input
            id="skill-name"
            value={form.name}
            maxLength={SKILL_NAME_MAX}
            placeholder="Contoh: Rekap Margin Mingguan"
            onChange={(event) => form.handleNameChange(event.target.value)}
            className="min-h-11 sm:min-h-9"
            required
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="skill-slug" className="text-sm font-medium text-foreground">
            Perintah pintas
          </label>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-11 shrink-0 items-center rounded-md border border-input bg-muted px-3 text-sm font-medium text-muted-foreground sm:h-9">
              /
            </span>
            <Input
              id="skill-slug"
              value={form.slug}
              maxLength={SKILL_SLUG_MAX}
              placeholder="rekap-margin"
              aria-invalid={form.slugTaken}
              aria-describedby={form.slugError !== null ? 'skill-slug-error' : undefined}
              onChange={(event) => form.handleSlugChange(event.target.value)}
              className="min-h-11 sm:min-h-9"
              required
            />
          </div>
          {form.slugError !== null ? (
            <p
              id="skill-slug-error"
              role="alert"
              className="text-xs font-medium text-red-800 dark:text-red-200"
            >
              {form.slugError}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Huruf kecil, angka, dan tanda hubung (2 sampai 40 karakter).
            </p>
          )}
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="skill-description" className="text-sm font-medium text-foreground">
            Deskripsi singkat
          </label>
          <Input
            id="skill-description"
            value={form.description}
            maxLength={SKILL_DESCRIPTION_MAX}
            placeholder="Ringkas kapan skill ini digunakan."
            onChange={(event) => form.setDescription(event.target.value)}
            className="min-h-11 sm:min-h-9"
          />
        </div>

        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium text-foreground">Ikon</legend>
          <div className="grid grid-cols-6 gap-2">
            {SKILL_ICON_ALLOWLIST.map((iconName) => {
              const selected = form.icon === iconName;
              const meta = SKILL_ICON_META[iconName];
              return (
                <Button
                  key={iconName}
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={meta.label}
                  aria-pressed={selected}
                  title={meta.label}
                  onClick={() => form.setIcon(iconName)}
                  className={cn(
                    'min-h-11 w-full cursor-pointer sm:min-h-9',
                    selected
                      ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground dark:border-primary dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground dark:border-border dark:bg-card dark:hover:bg-muted dark:hover:text-foreground',
                  )}
                >
                  <SkillIcon name={iconName} className="size-4" />
                </Button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="skill-instructions" className="text-sm font-medium text-foreground">
              Instruksi skill
            </label>
            <span className="text-xs tabular-nums text-muted-foreground">
              {form.instructions.length}/{SKILL_INSTRUCTIONS_MAX}
            </span>
          </div>
          <Textarea
            id="skill-instructions"
            value={form.instructions}
            maxLength={SKILL_INSTRUCTIONS_MAX}
            rows={5}
            placeholder="Tulis panduan kerja untuk Artha AI. Aturan keamanan dan persetujuan tetap berlaku."
            onChange={(event) => form.handleInstructionsChange(event.target.value)}
            className="resize-y"
            required
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
          <div className="min-w-0">
            <label htmlFor="skill-enabled" className="text-sm font-medium text-foreground">
              Aktif di Chat AI
            </label>
            <p className="text-xs text-muted-foreground">
              Tampilkan skill ini pada saran perintah &quot;/&quot;.
            </p>
          </div>
          <Switch
            id="skill-enabled"
            checked={form.isEnabled}
            onCheckedChange={form.setIsEnabled}
          />
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border bg-popover px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex sm:items-center sm:justify-end sm:pb-4">
        <Button
          type="button"
          variant="outline"
          disabled={isSaving}
          onClick={onCancel}
          className="min-h-11 cursor-pointer disabled:pointer-events-auto disabled:cursor-not-allowed sm:min-h-9"
        >
          Batal
        </Button>
        <Button
          type="submit"
          disabled={isSaving || form.slugTaken}
          className="min-h-11 cursor-pointer disabled:pointer-events-auto disabled:cursor-not-allowed sm:min-h-9"
        >
          {isSaving ? 'Menyimpan...' : form.isEdit ? 'Simpan Perubahan' : 'Simpan Skill'}
        </Button>
      </div>
    </form>
  );
}
