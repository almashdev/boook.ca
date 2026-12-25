import type { Metadata } from 'next';
import Link from 'next/link';
import { breadcrumbs } from '@almash/kit/seo';
import { KindBar } from '@/features/site/KindBar';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';
import { gatedPages } from '@/server/public';

// The hub of the place pages. It lists only pages that pass the quality gate, and is itself indexed only once one does.
export async function generateMetadata(): Promise<Metadata> {
  const pages = await gatedPages().catch(() => []);
  return meta({ title: 'Rentals by Type and Place', path: '/rentals', noindex: pages.length === 0,
    description: 'Short-term and monthly rentals by property type and place: real prices, free nights and the places themselves, from BOOOK listings in Ontario.' });
}
export default async function RentalsHub() {
  const pages = await gatedPages().catch(() => []);
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Rentals']], '/rentals')]} />
      <div className="container mx-auto px-6 max-w-4xl">
        <h1 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-4">Rentals by type and place</h1>
        <p className="text-lg text-gray-700 mb-8">Each page below is built from real BOOOK listings: their prices, their calendars and the places themselves.</p>
        <KindBar />
        {pages.length > 0
          ? <ul className="grid md:grid-cols-2 gap-3 mb-10">{pages.map((g) => <li key={g.path}><Link href={g.path} className="block border border-gray-200 p-4 font-medium hover:border-[#C9A84C]">{g.title}</Link></li>)}</ul>
          : <p className="mb-10 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-4">Place pages open here as our listings in each city grow. See everything you can book now, or send us your dates.</p>}
        <p className="flex flex-wrap gap-3"><Link href="/book" className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">See everything you can book</Link><Link href="/contact" className="px-6 py-3 border border-[#0A0A0A] font-medium">Send us your dates</Link></p>
      </div>
    </div>
  );
}
