import { ChevronRightIcon } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { SkillIcon } from '@/features/skills/components/skill-icon';
import type { SkillResource } from '@/features/skills/types/schema';
import { cn } from '@/lib/utils';

export interface SkillRowMobileProps {
  readonly skill: SkillResource;
  readonly isToggling: boolean;
  readonly onSelect: (skill: SkillResource) => void;
  readonly onToggleEnabled: (skill: SkillResource, nextEnabled: boolean) => void;
}

export function SkillRowMobile({
  skill,
  isToggling,
  onSelect,
  onToggleEnabled,
}: SkillRowMobileProps) {
  return (
    <article
      className={cn(
        'relative flex min-h-16 items-center gap-3 px-4 py-3.5 transition-colors duration-150 ease-in-out active:bg-muted/60 motion-reduce:transition-none',
        !skill.is_enabled && 'bg-card/70',
      )}
    >
      <div
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-accent text-accent-foreground',
          !skill.is_enabled && 'opacity-60',
        )}
      >
        <SkillIcon name={skill.icon} className="size-4" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="min-w-0 truncate text-sm font-medium leading-snug text-foreground">
            <button
              type="button"
              onClick={() => onSelect(skill)}
              className="max-w-full cursor-pointer truncate text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
            >
              {skill.name}
            </button>
          </h3>
        </div>
        <p className="truncate text-xs text-muted-foreground">
          /{skill.slug}
          {skill.description !== '' ? ` · ${skill.description}` : ''}
        </p>
      </div>

      {!skill.is_builtin ? (
        <div className="relative z-10 flex min-h-11 min-w-11 shrink-0 items-center justify-end">
          <Switch
            checked={skill.is_enabled}
            disabled={isToggling}
            aria-label={
              skill.is_enabled
                ? `Nonaktifkan skill ${skill.name}`
                : `Aktifkan skill ${skill.name}`
            }
            onCheckedChange={(checked) => onToggleEnabled(skill, checked)}
            className="disabled:cursor-not-allowed"
          />
        </div>
      ) : (
        <ChevronRightIcon
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      )}
    </article>
  );
}
