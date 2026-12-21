import type { ReactNode } from 'react';
import { MoonIcon, SunIcon } from 'lucide-react';
import { AppSidebar } from '@/components/custom/app-sidebar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import type { ThemeMode } from '@/hooks/useTheme';

interface MainLayoutProps {
  readonly children: ReactNode;
  readonly pageTitle: string;
  readonly pendingApprovalCount: number;
  readonly theme: ThemeMode;
  readonly onToggleTheme: () => void;
}

export function MainLayout({
  children,
  pageTitle,
  pendingApprovalCount,
  theme,
  onToggleTheme,
}: MainLayoutProps) {
  const isDark = theme === 'dark';

  return (
    <SidebarProvider>
      <AppSidebar pendingApprovalCount={pendingApprovalCount} />
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-4">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger className="size-10 sm:size-7" />
            <Separator orientation="vertical" className="h-4" />
            <span className="truncate text-sm font-medium text-muted-foreground">{pageTitle}</span>
          </div>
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
        </header>
        <main className="flex flex-1 flex-col gap-6 p-4 md:p-6">
          <div className="flex w-full max-w-5xl flex-col gap-6">{children}</div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
