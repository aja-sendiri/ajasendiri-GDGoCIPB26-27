import { PanelLeftIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import {
  SIDEBAR_ICON_MAP,
  getOrderedSidebarItems,
  isNavItemActive,
} from '@/config/navigation';
import { WorkspaceSwitcher } from '@/features/workspaces/components/workspace-switcher';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from '@/components/ui/sidebar';

export interface AppSidebarProps {
  readonly pendingApprovalCount: number;
}

export function AppSidebar({ pendingApprovalCount }: AppSidebarProps) {
  const { pathname } = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const navItems = getOrderedSidebarItems();
  const isCollapsed = state === 'collapsed';
  const toggleLabel = isCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar';

  return (
    <Sidebar
      variant="floating"
      collapsible="icon"
      className="md:pr-0 [&_[data-slot=sidebar-inner]]:relative [&_[data-slot=sidebar-inner]]:rounded-lg [&_[data-slot=sidebar-inner]]:border [&_[data-slot=sidebar-inner]]:border-sidebar-border [&_[data-slot=sidebar-inner]]:bg-card [&_[data-slot=sidebar-inner]]:shadow-none [&_[data-slot=sidebar-inner]]:ring-0"
    >
      <SidebarHeader className="shrink-0 justify-center px-2.5 pt-2.5 pb-2">
        <WorkspaceSwitcher />
      </SidebarHeader>

      <SidebarSeparator className="mx-2.5 data-horizontal:w-auto" />

      <SidebarContent>
        <SidebarGroup className="px-2.5 pt-3 pb-2">
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {navItems.map((item) => {
                const Icon = SIDEBAR_ICON_MAP[item.icon];
                const isActive = isNavItemActive(pathname, item.path);
                const badgeCount =
                  item.badgeKey === 'pendingApprovals' ? pendingApprovalCount : 0;

                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      asChild
                      tooltip={item.label}
                      isActive={isActive}
                      className="h-11 w-full cursor-pointer gap-0 overflow-hidden rounded-md p-0! font-normal transition-[background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none group-data-[collapsible=icon]:h-8! group-data-[collapsible=icon]:w-full! group-data-[collapsible=icon]:p-0! hover:bg-primary/10 hover:text-primary data-active:bg-primary data-active:font-normal data-active:text-primary-foreground data-active:hover:bg-primary data-active:hover:text-primary-foreground dark:hover:bg-primary/15 dark:hover:text-primary dark:data-active:hover:bg-primary dark:data-active:hover:text-primary-foreground sm:h-8 sm:text-[13px]"
                    >
                      <Link
                        to={item.path}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1 truncate pr-2.5 whitespace-nowrap transition-[opacity,max-width,padding] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:max-w-0 group-data-[collapsible=icon]:pr-0 group-data-[collapsible=icon]:opacity-0">
                          {item.label}
                        </span>
                      </Link>
                    </SidebarMenuButton>
                    {badgeCount > 0 ? (
                      <SidebarMenuBadge
                        className={
                          isActive
                            ? 'bg-primary-foreground/20 text-primary-foreground peer-data-active/menu-button:text-primary-foreground peer-hover/menu-button:text-primary-foreground text-[11px] tabular-nums transition-opacity duration-150 motion-reduce:transition-none peer-data-[size=default]/menu-button:top-1/2 -translate-y-1/2 group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:opacity-0'
                            : 'bg-primary/10 text-primary peer-hover/menu-button:text-primary text-[11px] tabular-nums transition-opacity duration-150 motion-reduce:transition-none peer-data-[size=default]/menu-button:top-1/2 -translate-y-1/2 group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:opacity-0 dark:bg-primary/20'
                        }
                      >
                        {badgeCount}
                      </SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarSeparator className="mx-2.5 hidden data-horizontal:w-auto md:block" />

      <SidebarFooter className="hidden px-2.5 pt-2 pb-2.5 md:flex">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              type="button"
              tooltip={toggleLabel}
              aria-label={toggleLabel}
              aria-expanded={!isCollapsed}
              onClick={toggleSidebar}
              className="size-8 cursor-pointer gap-0 overflow-hidden rounded-lg p-0! text-muted-foreground transition-[background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-0! hover:bg-primary/10 hover:text-primary dark:hover:bg-primary/15 dark:hover:text-primary"
            >
              <span className="flex size-8 shrink-0 items-center justify-center">
                <PanelLeftIcon className="size-4" aria-hidden="true" />
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
