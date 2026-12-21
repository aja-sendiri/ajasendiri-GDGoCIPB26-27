import {
  BarChart3Icon,
  CheckSquareIcon,
  FileTextIcon,
  FolderIcon,
  MessageSquareIcon,
  PackageIcon,
  ReceiptIcon,
  SettingsIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';

export type SidebarIconName =
  | 'check-square'
  | 'package'
  | 'users'
  | 'file-text'
  | 'receipt'
  | 'bar-chart'
  | 'message-square'
  | 'settings'
  | 'folder';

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
  'check-square': CheckSquareIcon,
  package: PackageIcon,
  users: UsersIcon,
  'file-text': FileTextIcon,
  receipt: ReceiptIcon,
  'bar-chart': BarChart3Icon,
  'message-square': MessageSquareIcon,
  settings: SettingsIcon,
  folder: FolderIcon,
};

export const SIDEBAR_NAV_ITEMS: readonly SidebarNavItem[] = [
  {
    id: 'approvals',
    label: 'Approval',
    path: '/approvals',
    icon: 'check-square',
    order: 1,
    badgeKey: 'pendingApprovals',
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

export function getDefaultRoutePath(): string {
  const firstItem = getOrderedSidebarItems()[0];
  return firstItem?.path ?? '/approvals';
}

export function findNavItemByPath(pathname: string): SidebarNavItem | undefined {
  return getOrderedSidebarItems().find(
    (item) => pathname === item.path || pathname.startsWith(`${item.path}/`),
  );
}
