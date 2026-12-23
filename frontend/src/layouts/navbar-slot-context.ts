import { createContext, useContext } from 'react';

export const NavbarLeadingSlotContext = createContext<HTMLElement | null>(null);
export const NavbarTitleSetterContext = createContext<
  ((title: string | null) => void) | null
>(null);
export const NavbarRailOpenSetterContext = createContext<
  ((open: boolean) => void) | null
>(null);

export function useNavbarLeadingSlot(): HTMLElement | null {
  return useContext(NavbarLeadingSlotContext);
}

export function useSetNavbarTitle(): ((title: string | null) => void) | null {
  return useContext(NavbarTitleSetterContext);
}

export function useSetNavbarRailOpen(): ((open: boolean) => void) | null {
  return useContext(NavbarRailOpenSetterContext);
}
