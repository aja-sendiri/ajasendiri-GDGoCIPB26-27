import type { ReactNode } from 'react';

interface MainLayoutProps {
  children: ReactNode;
  contextLabel?: string;
}

export function MainLayout({
  children,
  contextLabel = 'Konteks Sistem',
}: MainLayoutProps) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <span className="app-brand">Artha</span>
          <span className="app-context-label">{contextLabel}</span>
        </div>
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}
