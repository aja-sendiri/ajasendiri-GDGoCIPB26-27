import { describe, expect, mock, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router';
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing';
import { AuthContext, type AuthContextValue } from '@/context/auth-context';
import {
  LegalRouteLayout,
  PrivacyContent,
  PrivacyPage,
  TermsContent,
  TermsPage,
} from '@/features/legal';

mock.module('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      refreshSession: async () => ({ data: { session: null, user: null }, error: null }),
      signOut: async () => ({ error: null }),
    },
  },
}));

const { AuthPage } = await import('@/features/auth/pages/auth.page');

const MOCK_AUTH_VALUE: AuthContextValue = {
  session: null,
  user: null,
  loading: false,
  isConfigured: true,
  authEvent: null,
  isRecoveryMode: false,
  signOut: async () => {},
};

function renderWithRouter(element: ReturnType<typeof createElement>, initialEntry: string) {
  return renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [initialEntry] }, element),
  );
}

function renderLegalRoute(initialEntry: '/terms' | '/privacy') {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [initialEntry] },
      createElement(
        Routes,
        null,
        createElement(
          Route,
          { element: createElement(LegalRouteLayout) },
          createElement(Route, { path: '/terms', element: createElement(TermsContent) }),
          createElement(Route, { path: '/privacy', element: createElement(PrivacyContent) }),
        ),
      ),
    ),
  );
}

describe('legal public pages', () => {
  test('renders TermsPage with DataTabs slider, Bahasa Indonesia sections, links, and no em dash', () => {
    const html = renderWithRouter(createElement(TermsPage), '/terms');

    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('data-animated="false"');
    expect(html).toContain('data-[animated=true]:motion-reduce:transition-none');
    expect(html).toContain('Syarat &amp; Ketentuan');
    expect(html).toContain('Kebijakan Privasi');
    expect(html).toContain('Terakhir diperbarui: 25 Desember 2026');
    expect(html).toContain('Penerimaan Ketentuan dan Penggunaan Layanan');
    expect(html).toContain('Akun dan Keamanan');
    expect(html).toContain('Human-in-the-Loop');
    expect(html).toContain('gmail.readonly');
    expect(html).toContain('gmail.send');
    expect(html).toContain('aja-sendiri/artha');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/auth"');
    expect(html).toContain('Kembali ke masuk');
    expect(html).not.toContain('\u2014');
    expect(html).not.toContain('font-mono');
  });

  test('renders PrivacyPage with DataTabs slider, honest AI warning, links, and no em dash', () => {
    const html = renderWithRouter(createElement(PrivacyPage), '/privacy');

    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('data-animated="false"');
    expect(html).toContain('data-[animated=true]:motion-reduce:transition-none');
    expect(html).toContain('Kebijakan Privasi');
    expect(html).toContain('Syarat &amp; Ketentuan');
    expect(html).toContain('Terakhir diperbarui: 25 Desember 2026');
    expect(html).toContain('Data yang Dikumpulkan');
    expect(html).toContain('Pemrosesan AI dan Peringatan Privasi');
    expect(html).toContain('Gemini Free Tier');
    expect(html).toContain('gmail.readonly');
    expect(html).toContain('gmail.send');
    expect(html).toContain('Row Level Security');
    expect(html).toContain('Hak Pengguna dan Penghapusan Data');
    expect(html).toContain('aja-sendiri/artha');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/auth"');
    expect(html).toContain('Kembali ke masuk');
    expect(html).not.toContain('\u2014');
    expect(html).not.toContain('font-mono');
  });

  test('renders persistent LegalRouteLayout shell with matching content for /terms and /privacy', () => {
    const termsHtml = renderLegalRoute('/terms');
    const privacyHtml = renderLegalRoute('/privacy');

    expect(termsHtml).toContain('role="tablist"');
    expect(termsHtml).toContain('Penerimaan Ketentuan dan Penggunaan Layanan');
    expect(termsHtml).toContain('href="/privacy"');

    expect(privacyHtml).toContain('role="tablist"');
    expect(privacyHtml).toContain('Pemrosesan AI dan Peringatan Privasi');
    expect(privacyHtml).toContain('href="/terms"');
  });

  test('renders AuthPage consent text without OTP notice or mandatory checkbox', () => {
    const NuqsWrapper = withNuqsTestingAdapter({ searchParams: '' });
    const html = renderToStaticMarkup(
      createElement(
        AuthContext.Provider,
        { value: MOCK_AUTH_VALUE },
        createElement(
          MemoryRouter,
          { initialEntries: ['/auth'] },
          createElement(NuqsWrapper, null, createElement(AuthPage)),
        ),
      ),
    );

    expect(html).not.toContain('Kami kirim kode 6 digit');
    expect(html).toContain('Dengan ini Anda menyetujui');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('Syarat dan kebijakan');
    expect(html).toContain('text-primary');
    expect(html).not.toContain('type="checkbox"');
    expect(html).not.toContain('\u2014');
  });
});
