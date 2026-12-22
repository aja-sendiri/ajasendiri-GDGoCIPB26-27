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

const EMPTY_FAILED_AVATAR_URLS: readonly string[] = [];

interface FailedAvatarState {
  readonly key: string;
  readonly urls: readonly string[];
}

export function AppSidebar({ pendingApprovalCount }: AppSidebarProps) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const navItems = getOrderedSidebarItems();
  const profile = resolveSidebarUserProfile(user);
  const profileIdentityKey = `${user?.id ?? 'anon'}::${profile.avatarUrls.join('|')}`;
  const [failedAvatarState, setFailedAvatarState] = useState<FailedAvatarState>({
    key: profileIdentityKey,
    urls: EMPTY_FAILED_AVATAR_URLS,
  });
  const failedAvatarUrls =
    failedAvatarState.key === profileIdentityKey
      ? failedAvatarState.urls
      : EMPTY_FAILED_AVATAR_URLS;
  const activeAvatarUrl =
    profile.avatarUrls.find((url) => !failedAvatarUrls.includes(url)) ?? null;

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
                      <SidebarMenuBadge className="font-mono tabular-nums peer-data-[size=default]/menu-button:top-1/2 -translate-y-1/2">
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
              asChild
              size="lg"
              tooltip={`${profile.displayName} (${profile.email})`}
              isActive={false}
              className="cursor-default hover:bg-transparent active:bg-transparent"
            >
              <div>
                {activeAvatarUrl !== null ? (
                  <img
                    src={activeAvatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedAvatarState((previous) => {
                        const baseUrls =
                          previous.key === profileIdentityKey
                            ? previous.urls
                            : EMPTY_FAILED_AVATAR_URLS;
                        return baseUrls.includes(activeAvatarUrl)
                          ? previous
                          : { key: profileIdentityKey, urls: [...baseUrls, activeAvatarUrl] };
                      })
                    }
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
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
