import Link from 'next/link';
import { breadcrumbs } from '@almash/kit/seo';
import { Marketplace } from '@/features/site/Marketplace';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { readFilters } from '@/lib/cards';
import { rpc } from '@/lib/db/repo';
import { SITE } from '@/lib/site-seo';
import { bookCards } from '@/server/book-cards';

export const metadata = meta({ title: 'Book a Stay or an Experience', path: '/book',
  description: 'Cars, stays, boats and more across Toronto and the GTA. Every car is booked through CarmaCars.ca. For the rest, pick your dates and we reply by email.' });

export default async function BookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams, f = readFilters({ get: (k) => { const v = q[k]; return (Array.isArray(v) ? v[0] : v) ?? null; } });
  const [{ cards, cars, categories }, taken] = await Promise.all([bookCards(), f.from && f.to ? rpc<string[]>('taken_slugs', { p_in: f.from, p_out: f.to }).catch(() => []) : []]);
  return (
    <div className="min-h-dvh bg-white pt-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Book']], '/book')]} />
      <div className="bg-[#0A0A0A] py-10 md:py-14 px-4 sm:px-6">
        <div className="container mx-auto text-center">
          <h1 className="text-3xl md:text-5xl font-bold text-white mb-3">Book an Experience</h1>
          <p className="text-white/70 text-lg"><Link className="underline" href="/cars-for-rent">{cars ? `${cars} cars for rent` : 'Cars for rent'}</Link> across the GTA, booked through CarmaCars.ca. Stays, boats and chauffeurs come from <Link className="underline" href="/find">local businesses</Link>. Need tickets? <Link className="underline" href="/contact">Send us your dates</Link>.</p>
        </div>
      </div>
      <Marketplace listings={cards} categories={categories} initial={f} initialTaken={taken} />
    </div>
  );
}
