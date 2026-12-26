import { resolveSkillIconEntry } from '@/features/skills/components/skill-icon-meta';
import type { SkillIconName } from '@/features/skills/types/schema';

export interface SkillIconProps {
  readonly name: SkillIconName;
  readonly className?: string;
}

export function SkillIcon({ name, className }: SkillIconProps) {
  const entry = resolveSkillIconEntry(name);
  const Icon = entry.Icon;
  return <Icon className={className} aria-hidden="true" />;
}
