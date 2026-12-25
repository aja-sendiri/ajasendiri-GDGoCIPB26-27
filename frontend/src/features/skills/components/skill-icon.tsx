import type { SkillIconName } from '../types/schema';
import { SKILL_ICON_META } from './skill-icon-meta';

export interface SkillIconProps {
  readonly name: SkillIconName;
  readonly className?: string;
}

export function SkillIcon({ name, className }: SkillIconProps) {
  const entry = SKILL_ICON_META[name] ?? SKILL_ICON_META.sparkles;
  const Icon = entry.Icon;
  return <Icon className={className} aria-hidden="true" />;
}
