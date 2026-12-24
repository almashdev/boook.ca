import { breadcrumbs } from '@almash/kit/seo';
import { Marketplace } from '@/features/site/Marketplace';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { readFilters, toCard } from '@/lib/cards';
import { rpc } from '@/lib/db/repo';
import { SITE } from '@/lib/site-seo';
import { catalogue, settings } from '@/server/public';

export const metadata = meta({ title: 'Book a Stay or an Experience', path: '/book',
  description: 'Browse properties, vehicles, boats, clubs and events across Toronto and the GTA. Pick your dates and send a request. We reply by email.' });

export default async function BookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams, f = readFilters({ get: (k) => { const v = q[k]; return (Array.isArray(v) ? v[0] : v) ?? null; } });
  const [listings, s, taken] = await Promise.all([catalogue().catch(() => []), settings(), f.from && f.to ? rpc<string[]>('taken_slugs', { p_in: f.from, p_out: f.to }).catch(() => []) : []]);
  const cards = listings.map(toCard);
  return (
    <div className="min-h-dvh bg-white pt-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Book']], '/book')]} />
      <div className="bg-[#0A0A0A] py-10 md:py-14 px-4 sm:px-6">
        <div className="container mx-auto text-center">
          <h1 className="text-3xl md:text-5xl font-bold text-white mb-3">Book an Experience</h1>
          <p className="text-white/70 text-lg">Properties, vehicles, boats, clubs, and events across the GTA. <a className="underline" href="/cars-for-rent">Cars for rent</a>, booked through CarmaCars.ca.</p>
          {cards.some((c) => c.is_sample) && <p className="text-white/70 text-sm mt-3">Listings marked Sample show the kind of listing we arrange. Ask about one and we match you with a real one.</p>}
        </div>
      </div>
      <Marketplace listings={cards} categories={s.categories} initial={f} initialTaken={taken} />
    </div>
  );
}
