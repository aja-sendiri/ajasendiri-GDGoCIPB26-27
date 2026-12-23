import { ArrowRightIcon, ClipboardCheckIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import type { ChatDraftSummary } from '../types/schema';
import { formatActionTypeLabel } from '../utils/chat-part-mapper';

export interface ChatDraftCardProps {
  readonly draft: ChatDraftSummary;
}

export function ChatDraftCard({ draft }: ChatDraftCardProps) {
  const title = draft.title ?? formatActionTypeLabel(draft.actionType);
  const description =
    draft.summary ?? 'Draf aksi siap ditinjau sebelum dijalankan oleh sistem.';
  const targetUrl = `/approvals?draft=${encodeURIComponent(draft.draftId)}`;

  return (
    <Item
      variant="outline"
      className="w-full flex-col items-stretch gap-3 rounded-xl border-border bg-secondary/50 p-3.5 sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <ItemMedia
          variant="icon"
          className="mt-0.5 size-9 shrink-0 rounded-lg bg-accent text-accent-foreground"
        >
          <ClipboardCheckIcon className="size-4" />
        </ItemMedia>
        <ItemContent className="min-w-0 gap-0.5">
          <ItemTitle className="line-clamp-1 text-sm font-semibold text-foreground">
            {title}
          </ItemTitle>
          <ItemDescription className="line-clamp-2 text-xs text-muted-foreground">
            {description}
          </ItemDescription>
        </ItemContent>
      </div>
      <ItemActions className="w-full sm:w-auto">
        <Button
          asChild
          variant="default"
          size="sm"
          className="min-h-11 w-full justify-center gap-1.5 sm:min-h-9 sm:w-auto"
        >
          <Link to={targetUrl}>
            Tinjau di Persetujuan
            <ArrowRightIcon className="size-3.5" />
          </Link>
        </Button>
      </ItemActions>
    </Item>
  );
}
