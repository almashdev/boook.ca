import type { Metadata } from 'next'
import { Inter, Geist_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { Navbar } from '@/components/navbar'
import { Footer } from '@/components/footer'
import { WhatsAppButton } from '@/components/whatsapp-button'
import './globals.css'

const inter = Inter({ 
  subsets: ["latin"],
  variable: '--font-inter'
})

const geistMono = Geist_Mono({ 
  subsets: ["latin"],
  variable: '--font-geist-mono'
})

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
    <html lang="en" className={`${inter.variable} ${geistMono.variable}`}>
      <body className="font-sans antialiased">
        <Navbar />
        <main>
          {children}
        </main>
        <Footer />
        <WhatsAppButton />
        <Analytics />
      </body>
    </html>
  )
}
