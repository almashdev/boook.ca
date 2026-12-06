import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CrossSell } from '@/features/site/CrossSell';
import { isSlug } from '@/lib/cross-sell';
import { recordScan } from '@/server/referrals';
import { listingPage } from '@/server/public';

// The page a property's QR code opens (REQ-026). Counting a scan is the only write; the page is never indexed.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Cars, boats, tickets and chauffeur | BOOOK', robots: { index: false, follow: false } };
type Props = { params: Promise<{ slug: string }> };
export default async function Page({ params }: Props) {
  const { slug } = await params;
  if (!isSlug(slug) || !(await recordScan(slug))) redirect('/services');
  const l = await listingPage(slug).catch(() => null);
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      <div className="container mx-auto px-6 max-w-4xl">
        <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-4">Welcome{l ? ` to ${l.title}` : ''}</h1>
        <p className="text-lg text-gray-700 mb-8">Add a car, a day on the water, tickets or a driver to your stay. We arrange it for you.</p>
        <CrossSell slug={slug} />
      </div>
    </div>
  );
}
