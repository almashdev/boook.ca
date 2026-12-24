import Link from 'next/link';
import { breadcrumbs } from '@almash/kit/seo';
import { Marketplace } from '@/features/site/Marketplace';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';
import { bookCards } from '@/server/book-cards';

export const metadata = meta({ title: 'Book a Stay or an Experience', path: '/book',
  description: 'Cars, stays, boats and more across Toronto and the GTA. Every car is booked through CarmaCars.ca. For the rest, pick your dates and we reply by email.' });

export default async function BookPage() {
  const { cards, cars, categories } = await bookCards();
  return (
    <div className="min-h-dvh bg-white">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Book']], '/book')]} />
      <div className="bg-[#0A0A0A] pt-32 pb-16 px-6">
        <div className="container mx-auto text-center">
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-4">Book an Experience</h1>
          <p className="text-white/60 text-lg"><Link className="underline" href="/cars-for-rent">{cars ? `${cars} cars for rent` : 'Cars for rent'}</Link> across the GTA, booked through CarmaCars.ca. Stays, boats and chauffeurs come from <Link className="underline" href="/find">local businesses</Link>. Need tickets? <Link className="underline" href="/contact">Send us your dates</Link>.</p>
        </div>
      </div>
      <Marketplace listings={cards} categories={categories} />
    </div>
  );
}
