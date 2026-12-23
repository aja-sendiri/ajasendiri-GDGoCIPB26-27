import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeftIcon, LogOutIcon, MoonIcon, SettingsIcon, SunIcon } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AppSidebar } from '@/components/custom/app-sidebar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import type { ThemeMode } from '@/hooks/useTheme';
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
  readonly theme: ThemeMode;
  readonly onToggleTheme: () => void;
  readonly onSignOut?: () => void;
  readonly fullHeight?: boolean;
  readonly hideSidebar?: boolean;
}

export function MainLayout({
  children,
  pageTitle,
  pendingApprovalCount,
  notificationsSlot,
  theme,
  onToggleTheme,
  onSignOut,
  fullHeight = false,
  hideSidebar = false,
}: MainLayoutProps) {
  const isDark = theme === 'dark';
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
      <header
        className={cn(
          'flex shrink-0 items-center justify-between',
          hideSidebar
            ? hasActiveChatTitle
              ? 'min-h-14 gap-3 bg-background px-3 py-2'
              : 'min-h-14 gap-2 bg-background px-4 py-2'
            : 'h-14 gap-2 border-b border-border bg-card px-4',
        )}
      >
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
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger className="size-10 rounded-full hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/20 dark:hover:text-primary sm:size-7" />
            <Separator orientation="vertical" className="h-4 data-vertical:self-center" />
            <span className="truncate text-sm font-medium text-muted-foreground">
              {navbarTitle ?? pageTitle}
            </span>
          </div>
        )}
        <div className="flex items-center gap-2">
          {notificationsSlot}
          {!hideSidebar ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                aria-pressed={isDark}
                className="size-10 rounded-full hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/20 dark:hover:text-primary sm:size-8"
              >
                {isDark ? <SunIcon /> : <MoonIcon />}
              </Button>
              {onSignOut !== undefined ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={onSignOut}
                  aria-label="Keluar"
                  className="size-10 rounded-full hover:bg-destructive/10 hover:text-red-700 focus-visible:border-destructive/50 focus-visible:ring-destructive/30 sm:size-8 dark:hover:bg-destructive/20 dark:hover:text-red-400"
                >
                  <LogOutIcon />
                </Button>
              ) : null}
            </>
          ) : (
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
          )}
        </div>
      </header>
      <main
        className={
          fullHeight
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden p-0'
            : 'flex flex-1 flex-col gap-6 p-4 md:p-6 lg:p-8'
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
    <SidebarProvider>
      <AppSidebar pendingApprovalCount={pendingApprovalCount} />
      <SidebarInset className="min-w-0">{layoutContent}</SidebarInset>
    </SidebarProvider>
  );
}
