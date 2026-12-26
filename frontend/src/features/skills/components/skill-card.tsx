import { Switch } from '@/components/ui/switch';
import { SkillIcon } from '@/features/skills/components/skill-icon';
import type { SkillResource } from '@/features/skills/types/schema';
import { cn } from '@/lib/utils';

export interface SkillCardProps {
  readonly skill: SkillResource;
  readonly isToggling: boolean;
  readonly onSelect: (skill: SkillResource) => void;
  readonly onToggleEnabled: (skill: SkillResource, nextEnabled: boolean) => void;
}

export function SkillCard({
  skill,
  isToggling,
  onSelect,
  onToggleEnabled,
}: SkillCardProps) {
  return (
    <article
      className={cn(
        'group relative flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-5 transition-colors duration-150 ease-in-out hover:border-border hover:bg-muted/35 motion-reduce:transition-none',
        !skill.is_enabled && 'bg-card/70',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-accent text-accent-foreground transition-opacity duration-150 motion-reduce:transition-none',
              !skill.is_enabled && 'opacity-60',
            )}
          >
            <SkillIcon name={skill.icon} className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 truncate font-heading text-base font-medium text-foreground">
                <button
                  type="button"
                  onClick={() => onSelect(skill)}
                  className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                >
                  {skill.name}
                </button>
              </h3>
            </div>
            <p className="truncate text-xs font-medium text-muted-foreground">
              /{skill.slug}
            </p>
          </div>
        </div>

        {!skill.is_builtin ? (
          <div className="relative z-10 flex shrink-0 items-center pt-1">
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
        ) : null}
      </div>

      <p
        className={cn(
          'line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground',
          !skill.is_enabled && 'opacity-75',
        )}
      >
        {skill.description !== '' ? skill.description : 'Tanpa deskripsi singkat.'}
      </p>
    </article>
  );
}
