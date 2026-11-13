import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL((process.env.APP_URL ?? 'https://boook.ca').replace(/\/$/, '')),
  icons: { icon: [{ url: '/icon', type: 'image/png' }], apple: '/apple-icon.png' }
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0A0A0A' };
// every page reads the database and carries a per-request nonce, so nothing is prerendered at build time
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-CA">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
