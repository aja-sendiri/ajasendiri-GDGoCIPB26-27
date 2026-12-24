import { useState } from 'react';
import {
  ArrowRightLeftIcon,
  CheckIcon,
  PlusIcon,
  RefreshCwIcon,
  SettingsIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspace } from '../workspace-context-value';
import { WorkspaceIconBadge } from '../workspace-icons';
import { resolveWorkspaceDisplayName } from '../workspaces.types';
import { CreateWorkspaceDialog } from './create-workspace-dialog';

export function WorkspaceSwitcher() {
  const { isMobile, state } = useSidebar();
  const {
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    businessName,
    loading,
    error,
    setActiveWorkspaceId,
    refreshWorkspaces,
  } = useWorkspace();
  const [createOpen, setCreateOpen] = useState(false);

  const isCollapsed = !isMobile && state === 'collapsed';
  const menuSide = isMobile ? 'bottom' : isCollapsed ? 'right' : 'bottom';
  const activeLabel =
    activeWorkspace !== null
      ? resolveWorkspaceDisplayName(activeWorkspace, businessName)
      : error !== null
        ? 'Gagal memuat'
        : 'Pilih Workspace';
  const activeSubtitle = activeWorkspace?.is_default ? 'Utama' : 'Workspace';

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            {isCollapsed ? (
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  tooltip={`Workspace: ${activeLabel}`}
                  className="justify-center gap-0 hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent"
                  aria-label={`Ganti workspace aktif (${activeLabel})`}
                >
                  <WorkspaceIconBadge
                    icon={activeWorkspace?.icon}
                    tone="primary"
                    className="size-7 rounded-sm [&_svg]:size-4"
                  />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
            ) : (
              <div className="flex min-h-11 w-full items-center gap-2 py-1.5 sm:h-10 sm:min-h-0">
                <WorkspaceIconBadge
                  icon={activeWorkspace?.icon}
                  tone="primary"
                  className="size-7 rounded-sm [&_svg]:size-4"
                />
                {loading && activeWorkspace === null ? (
                  <div className="flex flex-1 flex-col gap-1">
                    <Skeleton className="h-3 w-14" />
                    <Skeleton className="h-3.5 w-24" />
                  </div>
                ) : (
                  <div className="grid min-w-0 flex-1 text-left text-[13px] leading-tight">
                    <span className="truncate text-[11px] leading-tight text-muted-foreground">
                      {activeSubtitle}
                    </span>
                    <span className="truncate font-heading font-semibold text-sidebar-foreground">
                      {activeLabel}
                    </span>
                  </div>
                )}
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Ganti workspace aktif (${activeLabel})`}
                    className="ml-auto size-11 shrink-0 cursor-pointer rounded-sm text-muted-foreground hover:bg-primary/10 hover:text-primary data-[state=open]:bg-primary/10 data-[state=open]:text-primary dark:hover:bg-primary/15 dark:hover:text-primary dark:data-[state=open]:bg-primary/15 dark:data-[state=open]:text-primary sm:mr-1.5 sm:size-7"
                  >
                    <ArrowRightLeftIcon className="size-3.5" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
              </div>
            )}

            <DropdownMenuContent
              className="min-w-60 rounded-lg"
              align={isMobile ? 'end' : 'start'}
              side={menuSide}
              sideOffset={isMobile ? 4 : 8}
              onCloseAutoFocus={(event) => event.preventDefault()}
            >
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                Daftar <em>Workspace</em>
              </DropdownMenuLabel>

              {error !== null ? (
                <DropdownMenuItem
                  onSelect={() => {
                    void refreshWorkspaces();
                  }}
                  className="min-h-11 gap-2 sm:min-h-9"
                >
                  <RefreshCwIcon className="size-4" />
                  <span className="truncate">Muat ulang daftar</span>
                </DropdownMenuItem>
              ) : null}

              {workspaces.map((workspace) => {
                const isSelected = workspace.id === activeWorkspaceId;
                const displayName = resolveWorkspaceDisplayName(workspace, businessName);
                return (
                  <DropdownMenuItem
                    key={workspace.id}
                    onSelect={() => setActiveWorkspaceId(workspace.id)}
                    className="min-h-11 gap-2 sm:min-h-9"
                  >
                    <WorkspaceIconBadge icon={workspace.icon} size="sm" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{displayName}</span>
                      {workspace.is_default ? (
                        <span className="truncate text-xs text-muted-foreground">Utama</span>
                      ) : null}
                    </div>
                    {isSelected ? (
                      <CheckIcon className="ml-auto size-4 shrink-0 text-primary" />
                    ) : null}
                  </DropdownMenuItem>
                );
              })}

              {!loading && error === null && workspaces.length === 0 ? (
                <DropdownMenuItem disabled className="min-h-11 sm:min-h-9">
                  Belum ada workspace
                </DropdownMenuItem>
              ) : null}

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onSelect={() => setCreateOpen(true)}
                className="min-h-11 gap-2 sm:min-h-9"
              >
                <PlusIcon className="size-4" />
                <span>Tambah Workspace</span>
              </DropdownMenuItem>

              <DropdownMenuItem asChild className="min-h-11 gap-2 sm:min-h-9">
                <Link to="/settings">
                  <SettingsIcon className="size-4" />
                  <span>Kelola Workspace</span>
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}
