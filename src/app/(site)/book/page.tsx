import Link from 'next/link';
import { FLEET_CREDIT } from '@almash/kit/fleet-source';
import { breadcrumbs } from '@almash/kit/seo';
import { Marketplace, type Card } from '@/features/site/Marketplace';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';
import { fleet } from '@/server/fleet';
import { catalogue, settings } from '@/server/public';

export const metadata = meta({ title: 'Book a Stay or an Experience', path: '/book',
  description: 'Cars, stays, boats and more across Toronto and the GTA. Every car is booked through CarmaCars.ca. For the rest, pick your dates and we reply by email.' });

export default async function BookPage() {
  const [listings, all, s] = await Promise.all([catalogue().catch(() => []), fleet(), settings()]);
  // every car of the CarmaCars fleet, with its price and photo as they are there now; its button opens the car on CarmaCars.ca
  const cars: Card[] = all.map((c) => ({ slug: c.id, category: 'vehicle', title: c.name, location: c.area ?? 'Toronto', market: c.area && c.area !== 'Toronto' ? 'GTA' : 'Toronto', description: `${[c.seats ? `${c.seats} seats` : null, c.transmission, c.fuel, `${c.km_per_day} km a day included`].filter(Boolean).join(', ')}. ${FLEET_CREDIT}.`,
    price_cents: Math.round(c.daily_cad * 100), price_unit: 'day', max_guests: c.seats ?? 5, images: c.photo ? [c.photo] : [], available: true, url: c.book_url }));
  const cards: Card[] = listings.map((l) => ({ slug: l.slug, category: l.category, title: l.title, location: l.location, market: l.market, description: l.description, price_cents: l.price_cents, price_unit: l.price_unit,
    max_guests: l.max_guests, images: l.images.slice(0, 1), available: l.available }));
  return (
    <div className="min-h-dvh bg-white">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Book']], '/book')]} />
      <div className="bg-[#0A0A0A] pt-32 pb-16 px-6">
        <div className="container mx-auto text-center">
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-4">Book an Experience</h1>
          <p className="text-white/60 text-lg"><Link className="underline" href="/cars-for-rent">{cars.length ? `${cars.length} cars for rent` : 'Cars for rent'}</Link> across the GTA, booked through CarmaCars.ca. Need a stay, a boat or tickets? <Link className="underline" href="/contact">Send us your dates</Link>.</p>
        </div>
      </div>
      <Marketplace listings={[...cards, ...cars]} categories={s.categories} />
    </div>
  );
}
