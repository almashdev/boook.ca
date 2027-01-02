import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { AppShellMount } from '@/features/app-shell/AppShellMount';
import { ButtonMotion } from '@almash/kit/ui/button-motion';
import { SelectSearch } from '@almash/kit/select';
import { appShellOf, SHELL_MARK_SCRIPT } from '@/lib/native/shell';
import './globals.css';
import '@almash/kit/select/select.css';
import '@/features/app-shell/app-shell.css';
import { Amounts } from '@almash/kit/forms/amounts';
import { StaleGuard } from '@almash/kit/client-error/StaleGuard';
import { DomGuard } from '@/lib/client-error/DomGuard'
import { searchVerification } from '@almash/kit/seo'

export const metadata: Metadata = {
  metadataBase: new URL((process.env.APP_URL ?? 'https://boook.ca').replace(/\/$/, '')), verification: searchVerification(process.env),
  icons: { icon: [{ url: '/icon', type: 'image/png' }], apple: '/apple-icon.png' }
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0A0A0A' };
// every page reads the database and carries a per-request nonce, so nothing is prerendered at build time
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const h = await headers();
  // inside the store app (its user agent token) the page is marked before the first paint, so web-only parts never flash
  const shell = appShellOf(h.get('user-agent'));
  return (
    <html lang="en-CA" data-shell={shell ? 'app' : undefined} data-platform={shell?.platform}>
      <head><DomGuard /></head>
      <body className="font-sans antialiased"><StaleGuard /><Amounts />
        <script nonce={h.get('x-nonce') ?? undefined} dangerouslySetInnerHTML={{ __html: SHELL_MARK_SCRIPT }} />
        {children}
        <ButtonMotion /><SelectSearch />
        <AppShellMount />
      </body>
    </html>
  );
}
