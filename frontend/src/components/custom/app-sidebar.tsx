import { LogOutIcon } from 'lucide-react';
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
} from '@/components/ui/sidebar';

export interface AppSidebarProps {
  readonly pendingApprovalCount: number;
  readonly onSignOut?: () => void;
}

export function AppSidebar({
  pendingApprovalCount,
  onSignOut,
}: AppSidebarProps) {
  const { pathname } = useLocation();
  const navItems = getOrderedSidebarItems();

  return (
    <Sidebar
      variant="floating"
      collapsible="icon"
      className="md:pr-0 [&_[data-slot=sidebar-inner]]:relative [&_[data-slot=sidebar-inner]]:rounded-lg [&_[data-slot=sidebar-inner]]:border [&_[data-slot=sidebar-inner]]:border-sidebar-border [&_[data-slot=sidebar-inner]]:bg-card [&_[data-slot=sidebar-inner]]:shadow-none [&_[data-slot=sidebar-inner]]:ring-0 [&_[data-slot=sidebar-inner]]:md:rounded-tr-none"
    >
      <SidebarHeader className="shrink-0 justify-center px-2 pt-2.5 pb-1 group-data-[collapsible=icon]:px-2">
        <WorkspaceSwitcher />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="pt-5 lg:pt-6">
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
                      className="h-11 cursor-pointer rounded-sm font-normal transition-colors duration-150 group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:size-7! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:p-1.5! hover:bg-primary/10 hover:text-primary data-active:bg-primary data-active:font-normal data-active:text-primary-foreground data-active:hover:bg-primary data-active:hover:text-primary-foreground dark:hover:bg-primary/15 dark:hover:text-primary dark:data-active:hover:bg-primary dark:data-active:hover:text-primary-foreground sm:h-8 sm:px-2.5 sm:py-1 sm:text-[13px] sm:[&_svg]:size-4"
                    >
                      <Link
                        to={item.path}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <Icon />
                        <span className="group-data-[collapsible=icon]:hidden">
                          {item.label}
                        </span>
                      </Link>
                    </SidebarMenuButton>
                    {badgeCount > 0 ? (
                      <SidebarMenuBadge className="bg-terracotta-soft text-terracotta-soft-foreground text-[11px] tabular-nums peer-data-[size=default]/menu-button:top-1/2 -translate-y-1/2">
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

      {onSignOut !== undefined ? (
        <SidebarFooter className="px-2 pt-1 pb-2.5">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                type="button"
                tooltip="Keluar"
                onClick={onSignOut}
                className="h-11 cursor-pointer rounded-sm font-normal text-muted-foreground transition-colors duration-150 group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:size-7! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:p-1.5! hover:bg-destructive/10 hover:text-red-700 focus-visible:ring-destructive/30 dark:hover:bg-destructive/20 dark:hover:text-red-400 sm:h-8 sm:px-2.5 sm:py-1 sm:text-[13px] sm:[&_svg]:size-4"
              >
                <LogOutIcon aria-hidden="true" />
                <span className="group-data-[collapsible=icon]:hidden">
                  Keluar
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      ) : null}
    </Sidebar>
  );
}
