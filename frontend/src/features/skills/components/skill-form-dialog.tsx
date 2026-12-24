import { useState, type FormEvent } from 'react';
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
  SKILL_NAME_MIN,
  SKILL_SLUG_MAX,
  SKILL_SLUG_MIN,
  SKILL_SLUG_REGEX,
  buildDuplicateSkillSlug,
  slugifySkillName,
  type CreateSkillPayload,
  type SkillIconName,
  type SkillResource,
} from '../types/schema';
import { SkillIcon } from './skill-icon';
import { SKILL_ICON_META } from './skill-icon-meta';

export type SkillFormMode = 'create' | 'edit' | 'duplicate';

export interface SkillFormDialogProps {
  readonly open: boolean;
  readonly mode: SkillFormMode;
  readonly initialSkill: SkillResource | null;
  readonly isSaving: boolean;
  readonly serverError: string | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (payload: CreateSkillPayload) => Promise<void>;
}

function getInitialValues(mode: SkillFormMode, skill: SkillResource | null) {
  if (skill === null || mode === 'create') {
    return {
      name: '',
      slug: '',
      description: '',
      icon: 'sparkles' as SkillIconName,
      instructions: '',
      isEnabled: true,
      slugTouched: false,
    };
  }
  if (mode === 'duplicate') {
    const duplicateName = `${skill.name} (Salinan)`.slice(0, SKILL_NAME_MAX);
    return {
      name: duplicateName,
      slug: buildDuplicateSkillSlug(skill.slug),
      description: skill.description,
      icon: skill.icon,
      instructions: skill.instructions,
      isEnabled: true,
      slugTouched: true,
    };
  }
  return {
    name: skill.name,
    slug: skill.slug,
    description: skill.description,
    icon: skill.icon,
    instructions: skill.instructions,
    isEnabled: skill.is_enabled,
    slugTouched: true,
  };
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
  const initial = getInitialValues(mode, initialSkill);
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(initial.slugTouched);
  const [description, setDescription] = useState(initial.description);
  const [icon, setIcon] = useState<SkillIconName>(initial.icon);
  const [instructions, setInstructions] = useState(initial.instructions);
  const [isEnabled, setIsEnabled] = useState(initial.isEnabled);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isEdit = mode === 'edit';
  const title =
    mode === 'edit'
      ? 'Ubah Skill'
      : mode === 'duplicate'
        ? 'Duplikat Skill'
        : 'Tambah Skill Baru';
  const descriptionText =
    mode === 'edit'
      ? 'Perbarui detail dan instruksi skill kustom pada workspace ini.'
      : 'Buat instruksi khusus yang bisa dipanggil lewat tanda "/" di Chat AI.';

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched) {
      setSlug(slugifySkillName(value));
    }
    setValidationError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const normalizedSlug = slug.trim().toLowerCase();
    const trimmedDescription = description.trim();
    const trimmedInstructions = instructions.trim();

    if (trimmedName.length < SKILL_NAME_MIN || trimmedName.length > SKILL_NAME_MAX) {
      setValidationError(`Nama skill harus antara ${SKILL_NAME_MIN} sampai ${SKILL_NAME_MAX} karakter.`);
      return;
    }
    if (
      normalizedSlug.length < SKILL_SLUG_MIN ||
      normalizedSlug.length > SKILL_SLUG_MAX ||
      !SKILL_SLUG_REGEX.test(normalizedSlug)
    ) {
      setValidationError('Slug harus 2 sampai 40 karakter huruf kecil, angka, atau tanda hubung.');
      return;
    }
    if (trimmedDescription.length > SKILL_DESCRIPTION_MAX) {
      setValidationError(`Deskripsi maksimal ${SKILL_DESCRIPTION_MAX} karakter.`);
      return;
    }
    if (trimmedInstructions.length === 0 || trimmedInstructions.length > SKILL_INSTRUCTIONS_MAX) {
      setValidationError(`Instruksi harus antara 1 sampai ${SKILL_INSTRUCTIONS_MAX} karakter.`);
      return;
    }

    setValidationError(null);
    await onSubmit({
      name: trimmedName,
      slug: normalizedSlug,
      description: trimmedDescription,
      icon,
      instructions: trimmedInstructions,
      is_enabled: isEnabled,
    });
  };

  const activeError = validationError ?? serverError;

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{descriptionText}</DialogDescription>
      </DialogHeader>

      {activeError !== null ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
          {activeError}
        </p>
      ) : null}

      <div className="grid gap-1.5">
        <label htmlFor="skill-name" className="text-sm font-medium text-foreground">
          Nama skill
        </label>
        <Input
          id="skill-name"
          value={name}
          maxLength={SKILL_NAME_MAX}
          placeholder="Contoh: Rekap Margin Mingguan"
          onChange={(event) => handleNameChange(event.target.value)}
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
            value={slug}
            maxLength={SKILL_SLUG_MAX}
            placeholder="rekap-margin"
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(event.target.value.toLowerCase());
              setValidationError(null);
            }}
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
          value={description}
          maxLength={SKILL_DESCRIPTION_MAX}
          placeholder="Ringkas kapan skill ini digunakan."
          onChange={(event) => setDescription(event.target.value)}
          className="min-h-11 sm:min-h-9"
        />
      </div>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium text-foreground">Ikon</legend>
        <div className="grid grid-cols-6 gap-2">
          {SKILL_ICON_ALLOWLIST.map((iconName) => {
            const selected = icon === iconName;
            const meta = SKILL_ICON_META[iconName];
            return (
              <button
                key={iconName}
                type="button"
                aria-label={meta.label}
                aria-pressed={selected}
                title={meta.label}
                onClick={() => setIcon(iconName)}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9',
                  selected
                    ? 'border-primary bg-accent text-accent-foreground'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <SkillIcon name={iconName} className="size-4" />
              </button>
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
            {instructions.length}/{SKILL_INSTRUCTIONS_MAX}
          </span>
        </div>
        <Textarea
          id="skill-instructions"
          value={instructions}
          maxLength={SKILL_INSTRUCTIONS_MAX}
          rows={5}
          placeholder="Tulis panduan kerja untuk Artha AI. Aturan keamanan dan persetujuan tetap berlaku."
          onChange={(event) => {
            setInstructions(event.target.value);
            setValidationError(null);
          }}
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
          checked={isEnabled}
          onCheckedChange={setIsEnabled}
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
          {isSaving ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Skill'}
        </Button>
      </DialogFooter>
    </form>
  );
}
