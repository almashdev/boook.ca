import { breadcrumbs } from '@almash/kit/seo';
import { Marketplace } from '@/features/site/Marketplace';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';
import { catalogue, settings } from '@/server/public';

export const metadata = meta({ title: 'Book a Stay or an Experience', path: '/book',
  description: 'Browse properties, vehicles, boats, clubs and events across Toronto and the GTA. Pick your dates and send a request. We reply by email.' });

export default async function BookPage() {
  const [listings, s] = await Promise.all([catalogue().catch(() => []), settings()]);
  const cards = listings.map((l) => ({ slug: l.slug, category: l.category, title: l.title, location: l.location, market: l.market, description: l.description, price_cents: l.price_cents, price_unit: l.price_unit,
    max_guests: l.max_guests, images: l.images.slice(0, 1), available: l.available, is_sample: l.is_sample }));
  return (
    <div className="min-h-dvh bg-white">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Book']], '/book')]} />
      <div className="bg-[#0A0A0A] pt-32 pb-16 px-6">
        <div className="container mx-auto text-center">
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-4">Book an Experience</h1>
          <p className="text-white/60 text-lg">Properties, vehicles, boats, clubs, and events across the GTA. <a className="underline" href="/cars-for-rent">Cars for rent</a>, booked through CarmaCars.ca.</p>
          {cards.some((c) => c.is_sample) && <p className="text-white/60 text-sm mt-3">Listings marked Sample show the kind of place we arrange. Ask about one and we match you with a real one.</p>}
        </div>
      </div>
      <Marketplace listings={cards} categories={s.categories} />
    </div>
  );
}
