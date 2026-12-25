import type { ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { ArrowLeftIcon, ExternalLinkIcon, ShieldCheckIcon } from 'lucide-react';
import { DataTabs, type DataTabItem } from '@/components/custom/data-tabs';

export type LegalDocumentKey = 'terms' | 'privacy';

export interface LegalPageLayoutProps {
  readonly activeDocument: LegalDocumentKey;
  readonly title?: string;
  readonly summary?: string;
  readonly lastUpdated?: string;
  readonly children: ReactNode;
}

export interface LegalSectionProps {
  readonly number: string;
  readonly title: string;
  readonly children: ReactNode;
}

interface LegalDocumentMeta {
  readonly path: '/terms' | '/privacy';
  readonly label: string;
  readonly title: string;
  readonly summary: string;
  readonly lastUpdated: string;
}

export const LEGAL_LAST_UPDATED = '25 Desember 2026';
export const LEGAL_REPOSITORY_URL = 'https://github.com/aja-sendiri/artha';

const LEGAL_DOCUMENTS: Readonly<Record<LegalDocumentKey, LegalDocumentMeta>> = {
  terms: {
    path: '/terms',
    label: 'Syarat & Ketentuan',
    title: 'Syarat & Ketentuan',
    summary:
      'Ketentuan ini mengatur penggunaan Artha sebagai asisten operasional UMKM, termasuk batasan layanan, keamanan akun, mekanisme persetujuan manusia, dan integrasi opsional.',
    lastUpdated: LEGAL_LAST_UPDATED,
  },
  privacy: {
    path: '/privacy',
    label: 'Kebijakan Privasi',
    title: 'Kebijakan Privasi',
    summary:
      'Kebijakan ini menjelaskan secara jujur data apa yang dikumpulkan oleh Artha, bagaimana data diproses termasuk oleh penyedia model AI, serta kendali yang Anda miliki atas data tersebut.',
    lastUpdated: LEGAL_LAST_UPDATED,
  },
};

const LEGAL_TABS: readonly DataTabItem<LegalDocumentKey>[] = [
  { value: 'terms', label: LEGAL_DOCUMENTS.terms.label },
  { value: 'privacy', label: LEGAL_DOCUMENTS.privacy.label },
];

export function LegalSection({ number, title, children }: LegalSectionProps) {
  return (
    <section className="space-y-3 border-t border-border pt-6 first:border-t-0 first:pt-0">
      <h2 className="font-heading text-lg font-semibold leading-snug tracking-tight text-foreground sm:text-xl">
        <span className="mr-2 text-primary">{number}.</span>
        {title}
      </h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground sm:text-[0.9375rem]">
        {children}
      </div>
    </section>
  );
}

export function LegalPageLayout({
  activeDocument,
  title,
  summary,
  lastUpdated,
  children,
}: LegalPageLayoutProps) {
  const navigate = useNavigate();
  const activeMeta = LEGAL_DOCUMENTS[activeDocument];
  const alternateKey: LegalDocumentKey = activeDocument === 'terms' ? 'privacy' : 'terms';
  const alternateMeta = LEGAL_DOCUMENTS[alternateKey];

  const handleTabChange = (nextDocument: LegalDocumentKey): void => {
    if (nextDocument === activeDocument) {
      return;
    }
    navigate(LEGAL_DOCUMENTS[nextDocument].path);
  };

  return (
    <div className="min-h-svh w-full overflow-x-clip bg-background text-foreground">
      <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col px-4 py-4 sm:px-6 sm:py-6">
        <header className="flex flex-wrap items-center justify-between gap-3 pb-6">
          <Link
            to="/auth"
            className="inline-flex min-h-11 items-center gap-2.5 rounded-lg px-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <ShieldCheckIcon className="size-4" aria-hidden="true" />
            </span>
            <span className="font-heading text-lg font-semibold tracking-tight text-foreground">
              Artha
            </span>
          </Link>

          <Link
            to="/auth"
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <ArrowLeftIcon className="size-4 shrink-0" aria-hidden="true" />
            <span>Kembali ke masuk</span>
          </Link>
        </header>

        <main className="flex-1">
          <DataTabs value={activeDocument} onValueChange={handleTabChange} tabs={LEGAL_TABS}>
            <article className="min-w-0 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xs sm:p-8">
              <div className="mb-6 space-y-2.5 border-b border-border pb-6">
                <p className="text-xs font-medium text-muted-foreground">
                  Terakhir diperbarui: {lastUpdated ?? activeMeta.lastUpdated}
                </p>
                <h1 className="font-heading text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-3xl">
                  {title ?? activeMeta.title}
                </h1>
                <p className="text-sm leading-relaxed text-muted-foreground sm:text-[0.9375rem]">
                  {summary ?? activeMeta.summary}
                </p>
              </div>

              <div className="space-y-6 break-words">{children}</div>
            </article>
          </DataTabs>
        </main>

        <footer className="mt-8 flex flex-col gap-3 border-t border-border pt-6 pb-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link
              to={alternateMeta.path}
              className="inline-flex min-h-11 cursor-pointer items-center font-medium text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:rounded-xs focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none sm:min-h-8"
            >
              Baca {alternateMeta.label}
            </Link>
            <Link
              to="/auth"
              className="inline-flex min-h-11 cursor-pointer items-center text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:rounded-xs focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none sm:min-h-8"
            >
              Kembali ke masuk
            </Link>
          </div>

          <a
            href={LEGAL_REPOSITORY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:rounded-xs focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none sm:min-h-8"
          >
            <span>github.com/aja-sendiri/artha</span>
            <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
          </a>
        </footer>
      </div>
    </div>
  );
}

export function LegalRouteLayout() {
  const { pathname } = useLocation();
  const activeDocument: LegalDocumentKey = pathname === '/privacy' ? 'privacy' : 'terms';

  return (
    <LegalPageLayout activeDocument={activeDocument}>
      <Outlet />
    </LegalPageLayout>
  );
}
