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
import { CreateWorkspaceDialog } from './create-workspace-dialog';

export function WorkspaceSwitcher() {
  const { isMobile, state } = useSidebar();
  const {
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    loading,
    error,
    setActiveWorkspaceId,
    refreshWorkspaces,
  } = useWorkspace();
  const [createOpen, setCreateOpen] = useState(false);

  const menuSide = isMobile ? 'bottom' : state === 'collapsed' ? 'right' : 'bottom';
  const activeLabel = activeWorkspace?.name ?? (error !== null ? 'Gagal memuat' : 'Pilih Workspace');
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
                className="min-h-11 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground sm:min-h-0"
                aria-label={`Ganti workspace aktif (${activeLabel})`}
              >
                <WorkspaceIconBadge icon={activeWorkspace?.icon} tone="primary" />
                {loading && activeWorkspace === null ? (
                  <div className="flex flex-1 flex-col gap-1">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-3.5 w-24" />
                  </div>
                ) : (
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate text-xs text-muted-foreground">
                      {activeSubtitle}
                    </span>
                    <span className="truncate font-heading font-semibold">{activeLabel}</span>
                  </div>
                )}
                <ChevronsUpDownIcon className="ml-auto size-4 shrink-0 text-muted-foreground" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              className="w-(--radix-dropdown-menu-trigger-width) min-w-60 rounded-lg"
              align="start"
              side={menuSide}
              sideOffset={4}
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
                return (
                  <DropdownMenuItem
                    key={workspace.id}
                    onSelect={() => setActiveWorkspaceId(workspace.id)}
                    className="min-h-11 gap-2 sm:min-h-9"
                  >
                    <WorkspaceIconBadge icon={workspace.icon} size="sm" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{workspace.name}</span>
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
