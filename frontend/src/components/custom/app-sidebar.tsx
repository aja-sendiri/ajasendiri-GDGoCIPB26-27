import { useState } from 'react';
import { ShieldCheckIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import {
  SIDEBAR_ICON_MAP,
  getOrderedSidebarItems,
  isNavItemActive,
} from '@/config/navigation';
import { useAuth } from '@/context/auth-context';
import { resolveSidebarUserProfile } from '@/lib/user-display';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
} from '@/components/ui/sidebar';

export interface AppSidebarProps {
  readonly pendingApprovalCount: number;
}

export function AppSidebar({ pendingApprovalCount }: AppSidebarProps) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const navItems = getOrderedSidebarItems();
  const profile = resolveSidebarUserProfile(user);
  const showAvatarImage =
    profile.avatarUrl !== null && profile.avatarUrl !== failedAvatarUrl;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              size="lg"
              tooltip="Artha: AI Copilot UMKM"
              isActive={false}
              className="cursor-pointer"
            >
              <Link to="/">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <ShieldCheckIcon className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-heading font-semibold">Artha</span>
                  <span className="truncate text-xs text-muted-foreground">AI Copilot UMKM</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigasi</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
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
                      className="min-h-11 cursor-pointer sm:min-h-8"
                    >
                      <Link
                        to={item.path}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <Icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {badgeCount > 0 ? (
                      <SidebarMenuBadge className="font-mono tabular-nums">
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

      <SidebarFooter>
        <SidebarSeparator className="mx-0" />
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              type="button"
              size="lg"
              tooltip={`${profile.displayName} (${profile.email})`}
              isActive={false}
              className="cursor-default hover:bg-transparent active:bg-transparent"
              aria-label={`Profil pengguna: ${profile.displayName}, ${profile.email}`}
            >
              {showAvatarImage && profile.avatarUrl !== null ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedAvatarUrl(profile.avatarUrl)}
                  className="size-8 shrink-0 rounded-lg object-cover ring-1 ring-sidebar-border"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground ring-1 ring-sidebar-border"
                >
                  {profile.initials}
                </div>
              )}
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium text-sidebar-foreground">
                  {profile.displayName}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {profile.email}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
