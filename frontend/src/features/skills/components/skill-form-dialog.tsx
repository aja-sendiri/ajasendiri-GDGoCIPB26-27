import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  SKILL_DESCRIPTION_MAX,
  SKILL_ICON_ALLOWLIST,
  SKILL_INSTRUCTIONS_MAX,
  SKILL_NAME_MAX,
  SKILL_SLUG_MAX,
  type CreateSkillPayload,
  type SkillResource,
} from '../types/schema';
import {
  useSkillFormDialog,
  type SkillFormMode,
} from '../hooks/useSkillFormDialog';
import { SkillIcon } from './skill-icon';
import { SKILL_ICON_META } from './skill-icon-meta';

export type { SkillFormMode } from '../hooks/useSkillFormDialog';

export interface SkillFormDialogProps {
  readonly open: boolean;
  readonly mode: SkillFormMode;
  readonly initialSkill: SkillResource | null;
  readonly isSaving: boolean;
  readonly serverError: string | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (payload: CreateSkillPayload) => Promise<void>;
}

export function SkillFormDialog({
  open,
  mode,
  initialSkill,
  isSaving,
  serverError,
  onOpenChange,
  onSubmit,
}: SkillFormDialogProps) {
  const formKey = `${mode}:${initialSkill?.id ?? 'new'}:${open ? 'open' : 'closed'}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <SkillFormInner
          key={formKey}
          mode={mode}
          initialSkill={initialSkill}
          isSaving={isSaving}
          serverError={serverError}
          onCancel={() => onOpenChange(false)}
          onSubmit={onSubmit}
        />
      </DialogContent>
    </Dialog>
  );
}

interface SkillFormInnerProps {
  readonly mode: SkillFormMode;
  readonly initialSkill: SkillResource | null;
  readonly isSaving: boolean;
  readonly serverError: string | null;
  readonly onCancel: () => void;
  readonly onSubmit: (payload: CreateSkillPayload) => Promise<void>;
}

function SkillFormInner({
  mode,
  initialSkill,
  isSaving,
  serverError,
  onCancel,
  onSubmit,
}: SkillFormInnerProps) {
  const form = useSkillFormDialog({
    mode,
    initialSkill,
    serverError,
    onSubmit,
  });

  return (
    <form onSubmit={(event) => void form.handleSubmit(event)} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{form.title}</DialogTitle>
        <DialogDescription>{form.descriptionText}</DialogDescription>
      </DialogHeader>

      {form.activeError !== null ? (
        <Alert
          variant="destructive"
          className="border-destructive/30 bg-destructive/10 px-3 py-2"
        >
          <AlertDescription className="text-xs font-medium text-destructive">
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
          Slug perintah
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
            onChange={(event) => form.handleSlugChange(event.target.value)}
            className="min-h-11 sm:min-h-9"
            required
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Huruf kecil, angka, dan tanda hubung (2 sampai 40 karakter).
        </p>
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
                    ? 'border-primary bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground dark:border-primary dark:bg-accent dark:hover:bg-accent dark:hover:text-accent-foreground'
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

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isSaving}
          onClick={onCancel}
          className="min-h-11 sm:min-h-9"
        >
          Batal
        </Button>
        <Button type="submit" disabled={isSaving} className="min-h-11 sm:min-h-9">
          {isSaving ? 'Menyimpan...' : form.isEdit ? 'Simpan Perubahan' : 'Simpan Skill'}
        </Button>
      </DialogFooter>
    </form>
  );
}
