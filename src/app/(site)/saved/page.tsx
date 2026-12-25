import { SavedPlaces } from '@/features/site/SavedPlaces';
import { meta } from '@/features/seo/meta';
import { cleanSlugs } from '@/lib/cards';
import { savedCards } from '@/server/saved';

export const metadata = meta({ title: 'Saved Places', path: '/saved', noindex: true, description: 'The places you saved on BOOOK, side by side: price, beds, guests and amenities. Share the list with the people you travel with.' });

export default async function SavedPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const s = cleanSlugs((await searchParams).s ?? '');
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16"><div className="container mx-auto px-4 sm:px-6">
      <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-3">{s.length ? 'A list for you' : 'Saved places'}</h1>
      <p className="text-gray-700 mb-8">{s.length ? 'Someone picked these places. Compare them side by side.' : 'Compare them side by side and share the list.'}</p>
      <SavedPlaces shared={s.length ? await savedCards(s).catch(() => []) : null} />
    </div></div>
  );
}
