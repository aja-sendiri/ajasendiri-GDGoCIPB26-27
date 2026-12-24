import { useState } from 'react';
import {
  CheckIcon,
  ChevronsUpDownIcon,
  PlusIcon,
  RefreshCwIcon,
  SettingsIcon,
} from 'lucide-react';
import { Link } from 'react-router';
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
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                tooltip={`Workspace: ${activeLabel}`}
                aria-label={`Ganti workspace aktif (${activeLabel})`}
                className="h-11 min-h-11 w-full cursor-pointer gap-0 overflow-hidden rounded-md p-0! transition-[background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none group-data-[collapsible=icon]:h-10! group-data-[collapsible=icon]:w-full! group-data-[collapsible=icon]:p-0! data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground sm:h-10 sm:min-h-0"
              >
                <WorkspaceIconBadge
                  icon={activeWorkspace?.icon}
                  tone="primary"
                  className="size-8 shrink-0 rounded-lg"
                />
                <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden pr-1.5 pl-2.5 whitespace-nowrap transition-[opacity,max-width,padding] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:max-w-0 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:opacity-0">
                  {loading && activeWorkspace === null ? (
                    <div className="flex flex-1 flex-col gap-1">
                      <Skeleton className="h-3 w-16" />
                      <Skeleton className="h-3.5 w-24" />
                    </div>
                  ) : (
                    <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                      <span className="truncate text-xs text-muted-foreground">
                        {activeSubtitle}
                      </span>
                      <span className="truncate font-heading font-semibold text-sidebar-foreground">
                        {activeLabel}
                      </span>
                    </div>
                  )}
                  <ChevronsUpDownIcon
                    aria-hidden="true"
                    className="ml-auto size-4 shrink-0 text-muted-foreground"
                  />
                </div>
              </SidebarMenuButton>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              className="w-(--radix-dropdown-menu-trigger-width) min-w-60 rounded-lg"
              align="start"
              side={menuSide}
              sideOffset={isCollapsed ? 8 : 4}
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
