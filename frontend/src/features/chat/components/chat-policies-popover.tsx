import { ShieldCheckIcon, Trash2Icon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import type { UseChatPoliciesResult } from '../hooks/useChatPolicies';
import { formatActionTypeLabel } from '../utils/chat-part-mapper';

export interface ChatPoliciesPopoverProps {
  readonly policiesState: UseChatPoliciesResult;
}

export function ChatPoliciesPopover({ policiesState }: ChatPoliciesPopoverProps) {
  const { policies, loading, error, revokingActionType, revokePolicy } = policiesState;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-11 min-h-11 cursor-pointer gap-1.5 rounded-full border border-transparent bg-transparent px-2.5 text-xs text-muted-foreground transition-[border-color,background-color,color] duration-200 ease-in-out motion-reduce:transition-none hover:border-border hover:bg-muted/50 hover:text-foreground data-[state=open]:border-border data-[state=open]:bg-muted/50 md:h-7 md:min-h-7"
        >
          <ShieldCheckIcon className="size-3.5" aria-hidden="true" />
          <span>Izin Aktif</span>
          {policies.length > 0 ? (
            <Badge variant="secondary" className="px-1.5 py-0 text-[11px] tabular-nums">
              {policies.length}
            </Badge>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} className="w-80 p-3">
        <div className="flex flex-col gap-2">
          <div>
            <h3 className="text-xs font-semibold text-foreground">
              Izin Otomatis Workspace
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Jenis aksi yang selalu diizinkan pada mode Otomatis.
            </p>
          </div>
          {error !== null ? (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
          {loading && policies.length === 0 ? (
            <p className="py-2 text-xs text-muted-foreground">Memuat kebijakan...</p>
          ) : policies.length === 0 ? (
            <p className="py-2 text-xs text-muted-foreground">
              Belum ada izin otomatis aktif pada workspace ini.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {policies.map((policy) => {
                const isRevoking = revokingActionType === policy.action_type;
                return (
                  <li
                    key={policy.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5"
                  >
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                      {formatActionTypeLabel(policy.action_type)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isRevoking}
                      onClick={() => {
                        void revokePolicy(policy.action_type);
                      }}
                      className="min-h-11 shrink-0 cursor-pointer gap-1 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed md:min-h-8"
                    >
                      <Trash2Icon className="size-3" aria-hidden="true" />
                      Cabut
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
