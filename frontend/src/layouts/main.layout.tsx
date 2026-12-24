import { useMemo, useState, type ReactNode } from 'react';
import {
  BugIcon,
  CheckIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
  UserIcon,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { AppSidebar } from '@/components/custom/app-sidebar';
import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { useTheme, type ThemePreference } from '@/hooks/useTheme';
import { HeaderBreadcrumb } from '@/layouts/header-breadcrumb';
import {
  HeaderBreadcrumbContext,
  type HeaderBreadcrumbDetail,
} from '@/layouts/header-breadcrumb-context';
import {
  resolveSidebarUserProfile,
  type UserDisplaySource,
} from '@/lib/user-display';

interface MainLayoutProps {
  readonly children: ReactNode;
  readonly pageTitle: string;
  readonly pendingApprovalCount: number;
  readonly notificationsSlot?: ReactNode;
  readonly user?: UserDisplaySource | null;
  readonly onSignOut?: () => void;
  readonly fullHeight?: boolean;
}

interface ThemeMenuOption {
  readonly value: ThemePreference;
  readonly label: string;
  readonly icon: LucideIcon;
}

const BUG_REPORT_URL = 'https://github.com/aja-sendiri/artha/issues/new';

const THEME_MENU_OPTIONS: readonly ThemeMenuOption[] = [
  { value: 'system', label: 'Sistem', icon: MonitorIcon },
  { value: 'light', label: 'Terang', icon: SunIcon },
  { value: 'dark', label: 'Gelap', icon: MoonIcon },
];

function NavbarProfileMenu({
  user,
  onSignOut,
}: {
  readonly user: UserDisplaySource | null;
  readonly onSignOut?: () => void;
}) {
  const [logoutOpen, setLogoutOpen] = useState(false);
  const profile = resolveSidebarUserProfile(user);
  const { preference, setThemePreference } = useTheme();
  const activeOption =
    THEME_MENU_OPTIONS.find((option) => option.value === preference) ??
    THEME_MENU_OPTIONS[0];
  const ActiveThemeIcon = activeOption?.icon ?? MonitorIcon;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Menu akun"
            className="relative size-10 cursor-pointer rounded-lg text-foreground after:absolute after:-inset-0.5 hover:bg-primary/15 hover:text-primary aria-expanded:bg-primary/15 aria-expanded:text-primary focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-primary/20 dark:hover:text-primary dark:aria-expanded:bg-primary/20 dark:aria-expanded:text-primary md:size-8 md:after:hidden"
          >
            <UserIcon className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={8}
          className="w-60 rounded-lg"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <DropdownMenuLabel className="flex flex-col gap-0.5 py-2 font-normal">
            <span className="truncate text-sm font-semibold text-foreground">
              {profile.displayName}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {profile.email}
            </span>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem asChild className="min-h-11 gap-2 md:min-h-9">
            <Link to="/settings">
              <SettingsIcon className="size-4" aria-hidden="true" />
              <span>Pengaturan</span>
            </Link>
          </DropdownMenuItem>

          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="min-h-11 gap-2 md:min-h-9">
              <ActiveThemeIcon className="size-4" aria-hidden="true" />
              <span>Tampilan</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent className="min-w-40 rounded-lg">
                {THEME_MENU_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const isSelected = preference === option.value;
                  return (
                    <DropdownMenuItem
                      key={option.value}
                      onSelect={(event) => {
                        event.preventDefault();
                        setThemePreference(option.value);
                      }}
                      className="min-h-11 gap-2 md:min-h-9"
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      <span>{option.label}</span>
                      {isSelected ? (
                        <CheckIcon
                          className="ml-auto size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      ) : null}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>

          <DropdownMenuSeparator />

          <DropdownMenuItem asChild className="min-h-11 gap-2 md:min-h-9">
            <a href={BUG_REPORT_URL} target="_blank" rel="noopener noreferrer">
              <BugIcon className="size-4" aria-hidden="true" />
              <span>Laporkan bug</span>
            </a>
          </DropdownMenuItem>

          {onSignOut !== undefined ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => setLogoutOpen(true)}
                className="min-h-11 gap-2 hover:bg-destructive/10 hover:text-red-700 focus:bg-destructive/10 focus:text-red-700 dark:hover:bg-destructive/20 dark:hover:text-red-400 dark:focus:bg-destructive/20 dark:focus:text-red-400 md:min-h-9"
              >
                <LogOutIcon className="size-4" aria-hidden="true" />
                <span>Keluar</span>
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      {onSignOut !== undefined ? (
        <ConfirmActionDialog
          open={logoutOpen}
          onOpenChange={setLogoutOpen}
          title="Keluar dari Artha?"
          description="Sesi Anda pada perangkat ini akan diakhiri. Anda perlu masuk kembali untuk mengakses workspace."
          confirmLabel="Keluar"
          cancelLabel="Batal"
          variant="destructive"
          onConfirm={() => {
            setLogoutOpen(false);
            onSignOut();
          }}
        />
      ) : null}
    </>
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
}: MainLayoutProps) {
  const [breadcrumbDetail, setBreadcrumbDetail] =
    useState<HeaderBreadcrumbDetail | null>(null);
  const breadcrumbContextValue = useMemo(
    () => ({ detail: breadcrumbDetail, setDetail: setBreadcrumbDetail }),
    [breadcrumbDetail],
  );

  return (
    <HeaderBreadcrumbContext.Provider value={breadcrumbContextValue}>
      <SidebarProvider className="[&>[data-slot=sidebar]]:[--sidebar-width:14.5rem] [&>[data-slot=sidebar]]:[--sidebar-width-icon:3.25rem] [&_[data-slot=sidebar-container]]:md:group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(2))+2px)] [&_[data-slot=sidebar-gap]]:md:group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(2))+2px)]">
        <AppSidebar pendingApprovalCount={pendingApprovalCount} />
        <SidebarInset
          className={
            fullHeight
              ? 'flex h-dvh min-w-0 flex-col overflow-hidden'
              : 'min-w-0'
          }
        >
          <div className="sticky top-0 z-20 shrink-0 bg-background pt-2">
            <header className="relative mx-2 flex h-14 shrink-0 items-center justify-between gap-2 rounded-2xl border border-border bg-card px-5 shadow-sm md:mr-2 md:ml-0 md:rounded-tl-none md:rounded-tr-lg md:rounded-br-lg md:rounded-bl-none md:border-l-0 md:shadow-none">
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
              <div className="flex min-w-0 items-center gap-2">
                <SidebarTrigger className="size-11 rounded-lg hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/20 dark:hover:text-primary md:hidden" />
                <HeaderBreadcrumb pageTitle={pageTitle} detail={breadcrumbDetail} />
              </div>
              <div className="flex items-center gap-2">
                {notificationsSlot}
                <NavbarProfileMenu user={user} onSignOut={onSignOut} />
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
        </SidebarInset>
      </SidebarProvider>
    </HeaderBreadcrumbContext.Provider>
  );
}
