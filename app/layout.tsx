import type { Metadata } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Navbar } from '@/components/navbar'
import { Footer } from '@/components/footer'
import { WhatsAppButton } from '@/components/whatsapp-button'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://boook.ca'),
  title: {
    default: 'BOOOK — Book an Extra Night, Stay, or Experience',
    template: '%s | BOOOK',
  },
  description: 'Full-service short-term rental and vehicle management across Toronto, the GTA, and US markets. Properties, vehicles, boats, clubs, and events — all managed by BOOOK.',
  keywords: [
    'Airbnb management Toronto', 'short-term rental management GTA',
    'Turo management Toronto', 'property management Toronto',
    'vehicle rental management', 'concierge services Toronto',
    'STR management', 'BOOOK',
  ],
  authors: [{ name: 'BOOOK', url: 'https://boook.ca' }],
  creator: 'BOOOK',
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  alternates: {
    canonical: 'https://boook.ca',
  },
  icons: {
    icon: [{ url: '/icon', type: 'image/png' }],
    apple: '/apple-icon.png',
  },
  openGraph: {
    title: 'BOOOK — Book an Extra Night, Stay, or Experience',
    description: 'Full-service short-term rental and vehicle management across Toronto, the GTA, and US markets.',
    url: 'https://boook.ca',
    siteName: 'BOOOK',
    locale: 'en_CA',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BOOOK — Book an Extra Night, Stay, or Experience',
    description: 'Full-service short-term rental and vehicle management across Toronto, the GTA, and US markets.',
    creator: '@boookca',
  },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: 'BOOOK',
  url: 'https://boook.ca',
  logo: 'https://boook.ca/icon',
  description: 'Full-service short-term rental and vehicle management across Toronto, the GTA, and US markets.',
  areaServed: ['Toronto', 'Greater Toronto Area', 'United States'],
  serviceType: [
    'Airbnb Management',
    'Short-Term Rental Management',
    'Turo Vehicle Management',
    'Concierge Services',
  ],
  sameAs: ['https://instagram.com/boookca'],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="font-sans antialiased">
        <Navbar />
        <main>
          {children}
        </main>
        <Footer />
        <WhatsAppButton />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
