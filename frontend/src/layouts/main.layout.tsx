import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SettingsIcon,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AppSidebar } from '@/components/custom/app-sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  resolveSidebarUserProfile,
  type UserDisplaySource,
} from '@/lib/user-display';
import { cn } from '@/lib/utils';
import {
  NavbarLeadingSlotContext,
  NavbarRailOpenSetterContext,
  NavbarTitleSetterContext,
} from '@/layouts/navbar-slot-context';

interface MainLayoutProps {
  readonly children: ReactNode;
  readonly pageTitle: string;
  readonly pendingApprovalCount: number;
  readonly notificationsSlot?: ReactNode;
  readonly user?: UserDisplaySource | null;
  readonly onSignOut?: () => void;
  readonly fullHeight?: boolean;
  readonly hideSidebar?: boolean;
}

function NavbarSidebarToggle() {
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === 'collapsed';

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      onClick={toggleSidebar}
      aria-label={isCollapsed ? 'Buka sidebar' : 'Tutup sidebar'}
      aria-expanded={!isCollapsed}
      className="relative hidden size-auto cursor-pointer rounded-xs bg-transparent p-0 text-muted-foreground after:absolute after:-inset-2 hover:bg-transparent hover:text-primary focus-visible:text-primary dark:hover:bg-transparent md:inline-flex"
    >
      {isCollapsed ? (
        <ChevronRightIcon className="size-4" aria-hidden="true" />
      ) : (
        <ChevronLeftIcon className="size-4" aria-hidden="true" />
      )}
    </Button>
  );
}

function NavbarProfilePopover({ user }: { readonly user: UserDisplaySource | null }) {
  const profile = resolveSidebarUserProfile(user);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Profil akun"
          className="relative size-8 cursor-pointer rounded-full p-0 ring-1 ring-border transition-opacity after:absolute after:-inset-1.5 hover:bg-transparent hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-transparent"
        >
          <Avatar size="default" className="size-8">
            {profile.avatarUrl !== null ? (
              <AvatarImage
                src={profile.avatarUrl}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
              />
            ) : null}
            <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">
              {profile.initials}
            </AvatarFallback>
          </Avatar>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-64 p-3">
        <div className="flex items-center gap-3">
          <Avatar size="lg" className="size-10 shrink-0 ring-1 ring-border">
            {profile.avatarUrl !== null ? (
              <AvatarImage
                src={profile.avatarUrl}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
              />
            ) : null}
            <AvatarFallback className="bg-primary/10 text-sm font-medium text-primary">
              {profile.initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">
              {profile.displayName}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {profile.email}
            </p>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function MainLayout({
  children,
  pageTitle,
  pendingApprovalCount,
  notificationsSlot,
  user = null,
  onSignOut,
  fullHeight = false,
  hideSidebar = false,
}: MainLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null);
  const [navbarTitle, setNavbarTitle] = useState<string | null>(null);
  const [isNavbarRailOpen, setIsNavbarRailOpen] = useState(false);
  const lastNonChatPathRef = useRef('/');

  useEffect(() => {
    if (!hideSidebar) {
      lastNonChatPathRef.current = `${location.pathname}${location.search}${location.hash}`;
    }
  }, [hideSidebar, location.hash, location.pathname, location.search]);

  const handleBack = useCallback(() => {
    navigate(lastNonChatPathRef.current);
  }, [navigate]);

  const hasActiveChatTitle = navbarTitle !== null;
  const alignTitleWithRail = isNavbarRailOpen && hasActiveChatTitle;
  const displayTitle = navbarTitle ?? pageTitle;

  const layoutContent = (
    <>
      <div className={hideSidebar ? undefined : 'sticky top-0 z-20 bg-background pt-2'}>
        <header
          className={cn(
            'flex shrink-0 items-center justify-between',
            hideSidebar
              ? hasActiveChatTitle
                ? 'min-h-14 gap-3 bg-background px-3 py-2'
                : 'min-h-14 gap-2 bg-background px-4 py-2'
              : 'relative mx-2 h-14 gap-2 rounded-2xl border border-border bg-card px-5 shadow-sm md:mr-2 md:ml-0 md:rounded-tl-none md:rounded-tr-lg md:rounded-br-lg md:rounded-bl-none md:border-l-0 md:shadow-none',
          )}
        >
        {!hideSidebar ? (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-px bottom-px -left-0.5 z-10 hidden w-[3px] bg-card md:block"
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 17 17"
              className="pointer-events-none absolute -bottom-[17px] -left-px z-10 hidden size-[17px] md:block"
            >
              <path
                d="M 0 0 L 17 0 L 17 0.5 A 16.5 16.5 0 0 0 0.5 17 L 0 17 Z"
                fill="var(--card)"
              />
              <path
                d="M 17 0.5 A 16.5 16.5 0 0 0 0.5 17"
                fill="none"
                stroke="var(--border)"
                strokeWidth="1"
              />
            </svg>
          </>
        ) : null}
        {hideSidebar ? (
          <div
            className={cn(
              'flex min-w-0 flex-1 items-center',
              hasActiveChatTitle ? 'gap-3' : 'gap-2',
            )}
          >
            <div
              className={cn(
                'flex shrink-0 items-center gap-2',
                hasActiveChatTitle &&
                  'motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-linear',
                hasActiveChatTitle && (isNavbarRailOpen ? 'lg:w-66' : 'lg:w-21'),
              )}
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleBack}
                aria-label="Kembali"
                className="size-10 shrink-0 rounded-full hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/20 dark:hover:text-primary sm:size-8"
              >
                <ChevronLeftIcon aria-hidden="true" />
              </Button>
              <div ref={setLeadingSlot} className="contents" />
              <Separator
                orientation="vertical"
                aria-hidden={alignTitleWithRail}
                className={cn(
                  'h-4 data-vertical:self-center motion-safe:transition-opacity motion-safe:duration-200 motion-safe:ease-linear',
                  alignTitleWithRail ? 'opacity-0' : 'opacity-100',
                )}
              />
            </div>
            <span
              key={displayTitle}
              className="navbar-title-enter min-w-0 flex-1 break-words text-sm font-medium leading-snug text-muted-foreground"
            >
              {displayTitle}
            </span>
          </div>
        ) : (
          <div className="flex min-w-0 items-center">
            <SidebarTrigger className="size-11 rounded-full hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/20 dark:hover:text-primary md:hidden" />
            <NavbarSidebarToggle />
          </div>
        )}
        <div className="flex items-center gap-2">
          {notificationsSlot}
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="size-11 rounded-full hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/20 dark:hover:text-primary sm:size-8"
          >
            <Link to="/settings" aria-label="Pengaturan" title="Pengaturan">
              <SettingsIcon aria-hidden="true" />
            </Link>
          </Button>
          <NavbarProfilePopover user={user} />
        </div>
        </header>
      </div>
      <main
        className={
          fullHeight
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden p-0'
            : 'flex flex-1 flex-col gap-6 p-4 md:px-6 md:pt-4 md:pb-6 lg:px-8 lg:pt-5 lg:pb-8'
        }
      >
        <div
          className={
            fullHeight
              ? 'flex min-h-0 w-full min-w-0 flex-1 flex-col'
              : 'flex w-full min-w-0 flex-col gap-6'
          }
        >
          {children}
        </div>
      </main>
    </>
  );

  if (hideSidebar) {
    return (
      <NavbarRailOpenSetterContext.Provider value={setIsNavbarRailOpen}>
        <NavbarTitleSetterContext.Provider value={setNavbarTitle}>
          <NavbarLeadingSlotContext.Provider value={leadingSlot}>
            <div
              className={
                fullHeight
                  ? 'flex h-dvh w-full min-w-0 flex-col overflow-hidden bg-background'
                  : 'flex min-h-dvh w-full min-w-0 flex-col bg-background'
              }
            >
              {layoutContent}
            </div>
          </NavbarLeadingSlotContext.Provider>
        </NavbarTitleSetterContext.Provider>
      </NavbarRailOpenSetterContext.Provider>
    );
  }

  return (
    <SidebarProvider className="[&>[data-slot=sidebar]]:[--sidebar-width:14.5rem] [&_[data-slot=sidebar-container]]:md:group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(2))+2px)] [&_[data-slot=sidebar-gap]]:md:group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(2))+2px)]">
      <AppSidebar
        pendingApprovalCount={pendingApprovalCount}
        onSignOut={onSignOut}
      />
      <SidebarInset className="min-w-0">
        {layoutContent}
      </SidebarInset>
    </SidebarProvider>
  );
}
