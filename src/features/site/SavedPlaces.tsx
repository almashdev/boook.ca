'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { amenities } from '@/lib/amenities';
import type { Card } from '@/lib/cards';
import { dollars, unitLabel } from '@/lib/money';
import { Photo } from './Photo';
import { ShareLink } from './ShareLink';
import { toggleSaved, useSaved } from './saved';

/** /saved: the saved places side by side. `shared` holds the places of a link someone sent; without it the list is this
 *  browser's own (or the account's, for a signed-in guest). */
export function SavedPlaces({ shared }: { shared: Card[] | null }) {
  const saved = useSaved(), key = shared ? '' : saved.join(',');
  const [mine, setMine] = useState<Card[] | null>(null), [error, setError] = useState('');
  useEffect(() => {
    if (shared) return;
    if (!key) { const t = window.setTimeout(() => setMine([]), 0); return () => window.clearTimeout(t); }
    const ctl = new AbortController();
    fetch(`/api/saved?s=${key}`, { signal: ctl.signal }).then(async (r) => { const j = (await r.json()) as { cards?: Card[]; error?: string }; if (r.ok) { setMine(j.cards ?? []); setError(''); } else setError(j.error ?? ''); })
      .catch((e: Error) => { if (e.name !== 'AbortError') setError('The places could not be loaded. Check your connection and try again.'); });
    return () => ctl.abort();
  }, [key, shared]);
  const cards = shared ?? mine?.filter((c) => saved.includes(c.slug)) ?? null;
  if (error) return <p role="alert" className="text-red-700">{error}</p>;
  if (!cards) return <p role="status" className="text-gray-600 min-h-[50dvh]">Loading your places.</p>;
  if (!cards.length) return (
    <div className="py-8 max-w-xl"><p className="text-xl font-semibold mb-2">{shared ? 'These places are no longer listed.' : 'Nothing saved yet.'}</p>
      <p className="text-gray-600 mb-6">Press the heart on any place to keep it here. Then compare them side by side and send the list to the people you travel with.</p>
      <Link href="/book" className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium">Browse places</Link></div>);
  const all = cards.map((c) => new Set(amenities(c.amenities).map((a) => a.label)));
  const names = [...new Set(all.flatMap((s) => [...s]))].sort((a, b) => all.filter((s) => s.has(b)).length - all.filter((s) => s.has(a)).length || a.localeCompare(b));
  const cheapest = new Set(cards.map((c) => c.price_unit)).size === 1 && cards.length > 1 ? Math.min(...cards.map((c) => c.price_cents)) : null;
  const rows: Array<[string, (c: Card, i: number) => React.ReactNode]> = [
    ['Price', (c) => <><strong>{dollars(c.price_cents)}</strong> / {unitLabel(c.price_unit)}{cheapest === c.price_cents && <span className="block text-xs text-[#7A5F14] font-semibold">Lowest here</span>}</>],
    ['Where', (c) => c.location], ['Guests', (c) => `Up to ${c.max_guests}`], ['Bedrooms', (c) => (c.bedrooms === null ? 'Not listed' : c.bedrooms === 0 ? 'Studio' : c.bedrooms)], ['Beds', (c) => c.beds ?? 'Not listed'], ['Bathrooms', (c) => c.baths ?? 'Not listed'],
    ...names.map((n): [string, (c: Card, i: number) => React.ReactNode] => [n, (_c, i) => (all[i]!.has(n) ? <><span aria-hidden="true" className="text-[#7A5F14] font-bold">&#10003;</span><span className="sr-only">Yes</span></> : <span className="text-gray-600">Not listed</span>)]),
  ];
  const unsaved = cards.filter((c) => !saved.includes(c.slug));
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <p className="font-semibold mr-2">{cards.length} {cards.length === 1 ? 'place' : 'places'}</p>
        <ShareLink title="Places on BOOOK" path={`/saved?s=${cards.map((c) => c.slug).join(',')}`} label="Share this list" />
        {shared && unsaved.length > 0 && <button type="button" onClick={async () => { for (const c of [...unsaved].reverse()) await toggleSaved(c.slug); }} className="min-h-11 px-4 bg-[#C9A84C] text-sm font-bold">Save {unsaved.length === 1 ? 'it' : `all ${unsaved.length}`}</button>}
        {shared && <Link href="/saved" className="underline text-sm py-3">My own list</Link>}
      </div>
      <div className="relative overflow-x-auto border border-gray-200" tabIndex={0} role="region" aria-label="Compare the places">
        <table className="text-sm border-collapse" style={{ minWidth: `${7 + cards.length * 12}rem` }}>
          <thead><tr><th className="sticky left-0 z-10 bg-white w-28 min-w-28 p-3 text-left align-bottom border-r border-gray-200"><span className="sr-only">What</span></th>
            {cards.map((c) => <th key={c.slug} scope="col" className="w-60 min-w-44 p-3 text-left align-top font-normal border-l border-gray-100">
              <span className="relative block aspect-video overflow-hidden bg-[#F5F3F0] mb-2"><Photo src={c.images[0]} alt={c.title} sizes="240px" /></span>
              {c.is_sample && <span className="inline-block bg-[#C9A84C] text-[#0A0A0A] text-xs font-semibold px-2 py-0.5 mb-1">Sample listing</span>}
              <Link href={`/book/${c.slug}`} className="block font-semibold underline">{c.title}</Link>
              {!shared && <button type="button" onClick={() => void toggleSaved(c.slug)} aria-label={`Remove ${c.title}`} className="min-h-11 text-xs underline text-gray-700">Remove</button>}</th>)}</tr></thead>
          <tbody>{rows.map(([k, cell]) => <tr key={k} className="border-t border-gray-200"><th scope="row" className="sticky left-0 z-10 bg-white p-3 text-left font-medium border-r border-gray-200">{k}</th>
            {cards.map((c, i) => <td key={c.slug} className="p-3 border-l border-gray-100">{cell(c, i)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="text-sm text-gray-600 mt-4">{cards.length > 1 ? 'Swipe the table to see every place. ' : ''}{shared ? '' : 'Sign in and your list is kept on your account.'}</p>
    </>
  );
}
