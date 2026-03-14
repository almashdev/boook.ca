import type { Metadata } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Navbar } from '@/components/navbar'
import { Footer } from '@/components/footer'
import { WhatsAppButton } from '@/components/whatsapp-button'
import './globals.css'

export const metadata: Metadata = {
  title: 'BOOOK | Book With More',
  description: 'Premium hospitality and mobility management. Property rentals, vehicle management, and concierge services across the GTA and US markets.',
  keywords: ['Airbnb management', 'property management', 'vehicle rental', 'Turo management', 'short-term rental', 'concierge services', 'Toronto', 'GTA'],
  authors: [{ name: 'BOOOK' }],
  openGraph: {
    title: 'BOOOK | Book With More',
    description: 'Premium hospitality and mobility management across the GTA and US markets.',
    url: 'https://boook.ca',
    siteName: 'BOOOK',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BOOOK | Book With More',
    description: 'Premium hospitality and mobility management across the GTA and US markets.',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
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
