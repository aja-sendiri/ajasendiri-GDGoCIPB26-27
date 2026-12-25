import { useState, type FormEvent } from 'react';
import {
  SKILL_DESCRIPTION_MAX,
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

export type SkillFormMode = 'create' | 'edit' | 'duplicate';

export interface UseSkillFormDialogParams {
  readonly mode: SkillFormMode;
  readonly initialSkill: SkillResource | null;
  readonly serverError: string | null;
  readonly onSubmit: (payload: CreateSkillPayload) => Promise<void>;
}

function getInitialValues(mode: SkillFormMode, skill: SkillResource | null) {
  if (skill === null || mode === 'create') {
    return {
      name: '',
      slug: '',
      description: '',
      icon: 'wrench' as SkillIconName,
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

export function useSkillFormDialog({
  mode,
  initialSkill,
  serverError,
  onSubmit,
}: UseSkillFormDialogParams) {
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

  const handleSlugChange = (value: string) => {
    setSlugTouched(true);
    setSlug(value.toLowerCase());
    setValidationError(null);
  };

  const handleInstructionsChange = (value: string) => {
    setInstructions(value);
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

  return {
    name,
    slug,
    description,
    icon,
    instructions,
    isEnabled,
    isEdit,
    title,
    descriptionText,
    activeError: validationError ?? serverError,
    setDescription,
    setIcon,
    setIsEnabled,
    handleNameChange,
    handleSlugChange,
    handleInstructionsChange,
    handleSubmit,
  };
}
