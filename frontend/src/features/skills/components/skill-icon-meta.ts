import {
  BellIcon,
  CalculatorIcon,
  ClipboardListIcon,
  FileTextIcon,
  FlaskConicalIcon,
  MailIcon,
  PackageIcon,
  ShoppingCartIcon,
  SparklesIcon,
  TagIcon,
  TrendingUpIcon,
  WrenchIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  DEFAULT_SKILL_ICON,
  skillIconSchema,
  type SkillIconName,
} from '@/features/skills/types/schema';

export const SKILL_ICON_META: Record<
  SkillIconName,
  { readonly label: string; readonly Icon: LucideIcon }
> = {
  sparkles: { label: 'Kilau', Icon: SparklesIcon },
  package: { label: 'Paket', Icon: PackageIcon },
  'shopping-cart': { label: 'Belanja', Icon: ShoppingCartIcon },
  'trending-up': { label: 'Tren Naik', Icon: TrendingUpIcon },
  'file-text': { label: 'Dokumen', Icon: FileTextIcon },
  bell: { label: 'Pengingat', Icon: BellIcon },
  'flask-conical': { label: 'Eksperimen', Icon: FlaskConicalIcon },
  wrench: { label: 'Perkakas', Icon: WrenchIcon },
  calculator: { label: 'Kalkulator', Icon: CalculatorIcon },
  mail: { label: 'Surel', Icon: MailIcon },
  'clipboard-list': { label: 'Daftar', Icon: ClipboardListIcon },
  tag: { label: 'Label', Icon: TagIcon },
};

export function resolveSkillIconEntry(name: string) {
  const parsed = skillIconSchema.safeParse(name);
  if (parsed.success && Object.hasOwn(SKILL_ICON_META, parsed.data)) {
    return SKILL_ICON_META[parsed.data];
  }
  return SKILL_ICON_META[DEFAULT_SKILL_ICON];
}
