import type { ReactNode } from 'react';
import { ArrowLeftIcon, LogOutIcon, MoonIcon, SunIcon } from 'lucide-react';
import { Link } from 'react-router';
import { AppSidebar } from '@/components/custom/app-sidebar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import type { ThemeMode } from '@/hooks/useTheme';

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

  const layoutContent = (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-4">
        <div className="flex min-w-0 items-center gap-2">
          {hideSidebar ? (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="min-h-11 shrink-0 gap-1.5 px-2 sm:min-h-8"
            >
              <Link to="/" aria-label="Kembali ke Dashboard">
                <ArrowLeftIcon aria-hidden="true" className="size-4" />
                <span className="hidden sm:inline">Dashboard</span>
              </Link>
            </Button>
          ) : (
            <SidebarTrigger className="size-10 sm:size-7" />
          )}
          <Separator orientation="vertical" className="h-4 data-vertical:self-center" />
          <span className="truncate text-sm font-medium text-muted-foreground">{pageTitle}</span>
        </div>
        <div className="flex items-center gap-2">
          {notificationsSlot}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            aria-pressed={isDark}
            className="size-10 sm:size-8"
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
              className="size-10 hover:bg-destructive/10 hover:text-red-700 focus-visible:border-destructive/50 focus-visible:ring-destructive/30 sm:size-8 dark:hover:bg-destructive/20 dark:hover:text-red-400"
            >
              <LogOutIcon />
            </Button>
          ) : null}
        </div>
      </header>
      <main
        className={
          fullHeight
            ? 'flex h-[calc(100dvh-3.5rem)] flex-1 flex-col overflow-hidden p-0'
            : 'flex flex-1 flex-col gap-6 p-4 md:p-6 lg:p-8'
        }
      >
        <div
          className={
            fullHeight
              ? 'flex h-full min-h-0 w-full min-w-0 flex-col'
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
      <div className="flex min-h-dvh w-full min-w-0 flex-col bg-background">
        {layoutContent}
      </div>
    );
  }

  return (
    <SidebarProvider>
      <AppSidebar pendingApprovalCount={pendingApprovalCount} />
      <SidebarInset className="min-w-0">{layoutContent}</SidebarInset>
    </SidebarProvider>
  );
}
