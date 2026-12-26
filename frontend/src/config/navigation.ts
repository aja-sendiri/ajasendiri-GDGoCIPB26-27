import {
  BarChart3Icon,
  BellIcon,
  CheckSquareIcon,
  FileTextIcon,
  FolderIcon,
  LayoutDashboardIcon,
  MessageSquareIcon,
  PackageIcon,
  ReceiptIcon,
  SettingsIcon,
  SparklesIcon,
  UsersIcon,
  WrenchIcon,
  type LucideIcon,
} from 'lucide-react';

export type SidebarIconName =
  | 'layout-dashboard'
  | 'bell'
  | 'check-square'
  | 'package'
  | 'users'
  | 'file-text'
  | 'receipt'
  | 'bar-chart'
  | 'message-square'
  | 'settings'
  | 'folder'
  | 'sparkles'
  | 'wrench';

export type SidebarBadgeKey = 'pendingApprovals';

export interface SidebarNavItem {
  readonly id: string;
  readonly label: string;
  readonly path: string;
  readonly icon: SidebarIconName;
  readonly order: number;
  readonly badgeKey?: SidebarBadgeKey;
}

export const SIDEBAR_ICON_MAP: Record<SidebarIconName, LucideIcon> = {
  'layout-dashboard': LayoutDashboardIcon,
  bell: BellIcon,
  'check-square': CheckSquareIcon,
  package: PackageIcon,
  users: UsersIcon,
  'file-text': FileTextIcon,
  receipt: ReceiptIcon,
  'bar-chart': BarChart3Icon,
  'message-square': MessageSquareIcon,
  settings: SettingsIcon,
  folder: FolderIcon,
  sparkles: SparklesIcon,
  wrench: WrenchIcon,
};

export const SIDEBAR_NAV_ITEMS: readonly SidebarNavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/',
    icon: 'layout-dashboard',
    order: 1,
  },
  {
    id: 'chat',
    label: 'Chat AI',
    path: '/chat',
    icon: 'message-square',
    order: 2,
  },
  {
    id: 'approvals',
    label: 'Persetujuan',
    path: '/approvals',
    icon: 'check-square',
    order: 3,
    badgeKey: 'pendingApprovals',
  },
  {
    id: 'files',
    label: 'Files',
    path: '/files',
    icon: 'folder',
    order: 4,
  },
  {
    id: 'skills',
    label: 'Skills',
    path: '/skills',
    icon: 'wrench',
    order: 5,
  },
];

export function getOrderedSidebarItems(): readonly SidebarNavItem[] {
  return [...SIDEBAR_NAV_ITEMS].sort((left, right) => {
    if (left.order !== right.order) {
      return left.order - right.order;
    }
    return left.label.localeCompare(right.label);
  });
}

export function isNavItemActive(pathname: string, itemPath: string): boolean {
  if (itemPath === '/') {
    return pathname === '/';
  }
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
}

export function getDefaultRoutePath(): string {
  const firstItem = getOrderedSidebarItems()[0];
  return firstItem?.path ?? '/';
}

export function findNavItemByPath(pathname: string): SidebarNavItem | undefined {
  return getOrderedSidebarItems().find((item) => isNavItemActive(pathname, item.path));
}
