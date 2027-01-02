import type { Metadata } from 'next';
import Link from 'next/link';
import { breadcrumbs } from '@almash/kit/seo';
import { Browse } from '@almash/kit/browse/Browse';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { PlaceCard } from '@/features/site/PlaceCard';
import { CREDIT } from '@/features/supply/words';
import { nounOf, readBrowse, SORTS, type Type } from '@/lib/browse';
import { SITE } from '@/lib/site-seo';
import { browse } from '@/server/browse';
import { KindBar } from '@/features/site/KindBar';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const WORDS: Record<Type | 'all', { title: string; h1: string; text: string }> = {
  all: { title: 'Rent Cars, Boats, Jet Skis and Stays', h1: 'Everything you can book', text: 'Cars, boats, jet skis, small stays and chauffeurs in one list. Pick what, where and when.' },
  car: { title: 'Cars for Rent in Toronto and the GTA', h1: 'Cars for rent', text: 'Every car is booked on CarmaCars.ca, at the price shown here.' },
  boat: { title: 'Boat Rentals Across Canada', h1: 'Boats for rent', text: 'Pontoons, fishing boats, charters and paddle boats from local companies.' },
  jet_ski: { title: 'Jet Ski Rentals Across Canada', h1: 'Jet skis for rent', text: 'Jet skis by the hour or the day from local companies.' },
  stay: { title: 'Small Stays Across Canada', h1: 'Stays', text: 'Cottages, cabins, condos, motels and inns run by people who live nearby.' },
  chauffeur: { title: 'Chauffeurs and Limousines in Canada', h1: 'Chauffeurs', text: 'Limousines, black SUVs and airport cars with a driver.' }
};
/** The page a search engine should keep for a category: the car page, and the town pages of the local businesses. */
const HOME_OF: Record<Type, string> = { car: '/cars-for-rent', boat: '/find/boats', jet_ski: '/find/jet-skis', stay: '/find/stays', chauffeur: '/find/chauffeurs' };
const wordsOf = (type: string | undefined) => WORDS[(type as Type) ?? 'all'] ?? WORDS.all;

/** One page for a search engine per category; every other filter is the same list, narrowed. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const s = readBrowse(await searchParams), w = wordsOf(s.type);
  return meta({ title: w.title, path: HOME_OF[s.type as Type] ?? '/book', noindex: Object.keys(s).some((k) => k !== 'type'), description: `${w.text} Filter by place, price and what you need, then request your dates.` });
}
export default async function BookPage({ searchParams }: Props) {
  const s = readBrowse(await searchParams), r = await browse(s).catch(() => null), w = wordsOf(s.type), dates = new URLSearchParams(Object.entries({ from: s.from, to: s.to, guests: s.guests }).flatMap(([k, v]) => (v ? [[k, v]] : []))).toString(), query = dates ? `?${dates}` : '';
  if (!r) return (
    <div className="min-h-dvh bg-white pt-24 pb-16"><div className="container mx-auto px-4 sm:px-6" data-testid="list-busy">
      <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-2">{w.h1}</h1>
      <p className="text-gray-700 mb-4">The list did not load just now. Open this page again in a minute, or <Link href="/contact" className="underline">send us your dates</Link> and a person looks for you.</p>
    </div></div>);
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16"><div className="container mx-auto px-4 sm:px-6">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Book']], '/book')]} />
      <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-2">{w.h1}</h1>
      <p className="text-gray-700 md:text-lg mb-4 max-w-3xl">{w.text}</p>
      <Browse path="/book" filters={r.filters} state={s} sorts={SORTS} total={r.total} page={r.page} pages={r.pages} noun={nounOf(s)} note={s.from && s.to && r.taken ? `${r.taken.toLocaleString('en-CA')} left out: taken or closed on your dates.` : undefined}>
        {r.cards.length ? <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">{r.cards.map((l) => <PlaceCard key={l.slug} l={l} query={query} />)}</div>
          : <div data-testid="no-match">
            <p className="text-xl font-semibold text-[#0A0A0A] mb-2">Nothing fits all of that yet.</p>
            <p className="text-gray-700 mb-6">Take a filter off, or <Link href="/contact" className="underline">send us your dates</Link> and we look for you.</p>
            {r.near.length > 0 && <><h2 className="text-lg font-bold mb-4">Without your other filters</h2><div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">{r.near.map((l) => <PlaceCard key={l.slug} l={l} query={query} level="h3" />)}</div></>}
          </div>}
      </Browse>
      <KindBar className="mt-12" />
      <p className="mt-6 text-gray-700">Rent one of these out? <Link href="/post-a-listing" className="underline font-medium">Add your listing for free</Link>. Browse by town: <Link href="/find" className="underline">local businesses in Canada</Link> or <Link href="/cars-for-rent" className="underline">cars for rent in Toronto</Link>.</p>
      <p className="text-xs text-gray-600 mt-6">{CREDIT}</p>
    </div></div>
  );
}
