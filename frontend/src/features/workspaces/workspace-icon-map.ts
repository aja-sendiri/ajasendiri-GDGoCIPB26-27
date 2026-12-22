import {
  BriefcaseIcon,
  Building2Icon,
  CoffeeIcon,
  FactoryIcon,
  LayersIcon,
  PackageIcon,
  ShoppingBagIcon,
  SparklesIcon,
  StoreIcon,
  TruckIcon,
  UtensilsIcon,
  WarehouseIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  DEFAULT_WORKSPACE_ICON,
  isWorkspaceIcon,
  type WorkspaceIcon,
} from './workspaces.types';

export const WORKSPACE_ICON_MAP: Record<WorkspaceIcon, LucideIcon> = {
  store: StoreIcon,
  coffee: CoffeeIcon,
  utensils: UtensilsIcon,
  'shopping-bag': ShoppingBagIcon,
  warehouse: WarehouseIcon,
  'building-2': Building2Icon,
  briefcase: BriefcaseIcon,
  factory: FactoryIcon,
  truck: TruckIcon,
  package: PackageIcon,
  sparkles: SparklesIcon,
  layers: LayersIcon,
};

export const WORKSPACE_ICON_LABEL_MAP: Record<WorkspaceIcon, string> = {
  store: 'Toko',
  coffee: 'Kopi',
  utensils: 'Kuliner',
  'shopping-bag': 'Belanja',
  warehouse: 'Gudang',
  'building-2': 'Gedung',
  briefcase: 'Bisnis',
  factory: 'Produksi',
  truck: 'Pengiriman',
  package: 'Paket',
  sparkles: 'Kreatif',
  layers: 'Umum',
};

export function normalizeWorkspaceIcon(icon: string | null | undefined): WorkspaceIcon {
  if (isWorkspaceIcon(icon)) {
    return icon;
  }
  return DEFAULT_WORKSPACE_ICON;
}

export function resolveWorkspaceIcon(icon: string | null | undefined): LucideIcon {
  return WORKSPACE_ICON_MAP[normalizeWorkspaceIcon(icon)];
}

export function getWorkspaceIconLabel(icon: string | null | undefined): string {
  return WORKSPACE_ICON_LABEL_MAP[normalizeWorkspaceIcon(icon)];
}
