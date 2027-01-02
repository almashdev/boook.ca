import Link from 'next/link';
import type { Card } from '@/server/supply';
import { Photo } from '@/features/site/Photo';
import { EXAMPLE, exampleOf } from '@/lib/examples';
import { KINDS, offerWord, placeText, priceText, styleWord, type PublicKind } from './words';
import { KindBar } from '@/features/site/KindBar';

const chip = 'inline-block bg-[#F5F3F0] border border-gray-200 px-2 py-1 text-xs text-[#0A0A0A]';
export const OfferTags = ({ keys }: { keys: string[] }) => (keys.length ? <ul className="flex flex-wrap gap-1.5">{keys.map((k) => <li key={k} className={chip}>{offerWord(k)}</li>)}</ul> : null);

/** One listing. A listing of an Ajar member opens on Ajar, where its calendar and its requests are. */
export function LocalCard({ c }: { c: Card }) {
  const price = priceText(c.price_cents, c.price_unit), title = c.title === c.business ? c.business : c.title, like = c.photo ? null : exampleOf(c.id, c.kind, c.style);
  const inside = (<>
    <span className="relative block aspect-[3/2] overflow-hidden"><Photo src={c.photo ?? like!.src} plain note={like ? EXAMPLE : null} alt={like ? `${EXAMPLE}: ${styleWord(c.style)}` : `${title}${c.town ? ` in ${c.town}` : ''}`} sizes="(max-width: 640px) 100vw, 33vw" /></span>
    <span className="grid gap-2 p-4">
      <span className="font-semibold text-[#0A0A0A] [overflow-wrap:anywhere]">{title}</span>
      <span className="text-sm text-gray-600">{[title === c.business ? styleWord(c.style) : c.business, placeText(c.town, c.region)].join(' · ')}</span>
      {price && <span className="text-sm font-semibold text-[#0A0A0A]">{price}</span>}
      {c.offers.length > 0 && <span className="text-sm text-gray-600">{c.offers.slice(0, 4).map(offerWord).join(', ')}</span>}
      {c.url && <span className="text-xs text-gray-600">Booked on ajar.rent</span>}
      {c.photo && c.photo_from && <span className="text-xs text-gray-600 [overflow-wrap:anywhere]">Photo: {c.photo_from.name}</span>}
    </span></>);
  const box = 'block h-full bg-white border border-gray-200 hover:border-[#0A0A0A] transition-colors duration-150';
  return c.url ? <a href={c.url} className={box}>{inside}</a> : <Link href={`/find/b/${c.slug}`} prefetch={false} className={box}>{inside}</Link>;
}
export const CardGrid = ({ items }: { items: Card[] }) => <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((c) => <li key={c.id}><LocalCard c={c} /></li>)}</ul>;

export function KindTabs({ on }: { on?: PublicKind }) {
  return (<nav aria-label="What are you looking for" className="flex flex-wrap gap-2 mb-8">{(Object.keys(KINDS) as PublicKind[]).map((k) => (
    <Link key={k} href={`/find/${KINDS[k].path}`} aria-current={k === on ? 'page' : undefined} className={`px-4 py-2.5 text-sm font-medium border ${k === on ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]' : 'bg-white text-[#0A0A0A] border-gray-300'}`}>{KINDS[k].plural}</Link>))}</nav>);
}
export function Crumbs({ trail }: { trail: Array<[string, string?]> }) {
  return (<nav aria-label="Breadcrumb" className="text-sm text-gray-600 mb-6">{trail.map(([name, href], i) => <span key={name}>{i > 0 && ' / '}{href ? <Link href={href} className="underline">{name}</Link> : <span aria-current="page" className="text-[#0A0A0A]">{name}</span>}</span>)}</nav>);
}
export const FindShell = ({ children }: { children: React.ReactNode }) => <div className="min-h-dvh bg-white pt-24 pb-16"><div className="container mx-auto px-6 max-w-5xl">{children}<KindBar className="mt-10" /></div></div>;
