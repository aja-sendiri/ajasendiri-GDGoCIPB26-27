import { CopyIcon, MessageSquareIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { SkillResource } from '../types/schema';
import { SkillIcon } from './skill-icon';

export interface SkillCardProps {
  readonly skill: SkillResource;
  readonly onUseInChat: () => void;
  readonly onDuplicate: (skill: SkillResource) => void;
  readonly onEdit: (skill: SkillResource) => void;
  readonly onDelete: (skill: SkillResource) => void;
}

export function SkillCard({
  skill,
  onUseInChat,
  onDuplicate,
  onEdit,
  onDelete,
}: SkillCardProps) {
  return (
    <Card
      className={cn(
        'flex h-full flex-col justify-between gap-4 transition-colors',
        !skill.is_enabled && 'opacity-75',
      )}
    >
      <CardHeader className="gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-accent text-accent-foreground">
              <SkillIcon name={skill.icon} className="size-4" />
            </div>
            <div className="min-w-0">
              <CardTitle className="truncate text-base">{skill.name}</CardTitle>
              <p className="truncate text-xs font-medium text-muted-foreground">
                /{skill.slug}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            <Badge variant={skill.is_builtin ? 'secondary' : 'outline'}>
              {skill.is_builtin ? 'Bawaan' : 'Kustom'}
            </Badge>
            {!skill.is_enabled ? <Badge variant="warning">Nonaktif</Badge> : null}
          </div>
        </div>
        <CardDescription className="line-clamp-2 min-h-10 text-sm">
          {skill.description !== '' ? skill.description : 'Tanpa deskripsi singkat.'}
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-0">
        <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <p className="line-clamp-3">{skill.instructions}</p>
        </div>
      </CardContent>

      <CardFooter className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onUseInChat}
          className="min-h-11 sm:min-h-9"
        >
          <MessageSquareIcon className="size-3.5" aria-hidden="true" />
          Gunakan di Chat
        </Button>
        <div className="flex items-center gap-1.5">
          {skill.is_builtin ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onDuplicate(skill)}
              className="min-h-11 sm:min-h-9"
            >
              <CopyIcon className="size-3.5" aria-hidden="true" />
              Duplikat
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Ubah skill ${skill.name}`}
                onClick={() => onEdit(skill)}
                className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
              >
                <PencilIcon className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Hapus skill ${skill.name}`}
                onClick={() => onDelete(skill)}
                className="min-h-11 min-w-11 text-destructive hover:bg-destructive/10 hover:text-destructive sm:min-h-9 sm:min-w-9"
              >
                <Trash2Icon className="size-4" aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}
