import 'server-only';
import { FLEET_CREDIT } from '@almash/kit/fleet-source';
import { change, type BrowseState, type Filter } from '@almash/kit/browse';
import { ask, carFacts, filtersOf, KIND_WORD, typeOfOwn, type Found, type Type } from '@/lib/browse';
import { toCard, type ListCard } from '@/lib/cards';
import { rpc } from '@/lib/db/repo';
import { EXAMPLE, exampleOf } from '@/lib/examples';
import type { PriceUnit } from '@/lib/money';
import { torontoToday } from '@/lib/toronto-day';
import { factWords, offerWord, placeText, styleWord } from '@/features/supply/words';
import { fleet } from './fleet';
import { cached } from './page-cache';
import { catalogue } from './public';
import type { Card as Local } from './supply';

// Everything to book, in one list (REQ-125): our own listings, every car of the CarmaCars fleet and the local businesses (REQ-119).
// The first two are read here and given to app.browse, which filters, counts, orders and pages all of them together.
export const PAGE = 24;
const PLAIN = { is_sample: false, bedrooms: null, beds: null, baths: null, amenities: [], available: true };
type Own = Awaited<ReturnType<typeof catalogue>>[number];
type Car = Awaited<ReturnType<typeof fleet>>[number];
const slug = (t: string | null): string => (t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const ownRow = (l: Own, type: Type, taken: boolean) => ({ id: l.slug, kind: type, title: l.title, words: l.location, region: l.market === 'USA' ? null : 'ON', town: l.city ?? l.market, near: l.market !== 'USA', price_cents: l.price_cents || null, homes: type === 'stay' && l.property_type ? [slug(l.property_type)] : [],
  beds: l.bedrooms, guests: l.max_guests, has: type === 'stay' ? l.amenities.map(slug) : [], photo: l.images.length > 0, first: true, taken });
const carTown = (c: Car): string => (c.area ?? 'Toronto').toLowerCase().replace(/(^|[ -])\p{L}/gu, (x) => x.toUpperCase());
/** The fleet draws a car it has no photo of yet: shown, and said to be an example. */
const standIn = (c: Car): boolean => !!c.photo?.includes('/sample-photos/');
const carRow = (c: Car) => ({ id: c.id, kind: 'car', title: c.name, words: `${c.make} ${c.model} ${c.class}`, region: 'ON', town: carTown(c), near: true, price_cents: Math.round(c.daily_cad * 100), guests: c.seats, ...carFacts(c), photo: !!c.photo && !standIn(c) });
const ownCard = (l: Own, type: Type): ListCard => ({ ...toCard(l), kind: KIND_WORD[type] });
/** A car of the CarmaCars fleet, with its price and photo as they are there now; its button opens the car on CarmaCars.ca. */
const carCard = (c: Car): ListCard => ({ slug: c.id, category: 'vehicle', kind: KIND_WORD.car, title: c.name, location: carTown(c), market: 'GTA', description: `${[c.seats ? `${c.seats} seats` : null, ...carFacts(c).has.map((k) => k.replace(/_/g, ' ')), `${c.km_per_day} km a day included`].filter(Boolean).join(', ')}. ${FLEET_CREDIT}.`,
  ...PLAIN, price_cents: Math.round(c.daily_cad * 100), price_unit: 'day', max_guests: 500, images: c.photo ? [c.photo] : [], ...(standIn(c) ? { example: EXAMPLE } : {}), url: c.book_url, cta: 'See this car on CarmaCars.ca' });
const CATEGORY: Record<Local['kind'], string> = { stay: 'property', boat: 'boat', jet_ski: 'boat', chauffeur: 'chauffeur' };
const localCard = (c: Local & { capacity: number | null }, like = c.photo ? null : exampleOf(c.id, c.kind, c.style)): ListCard => ({ slug: `local-${c.id}`, category: CATEGORY[c.kind], kind: KIND_WORD[c.kind], title: c.title, location: placeText(c.town, c.region), market: '',
  description: [c.title === c.business ? styleWord(c.style) : c.business, ...factWords(c.facts), ...c.offers.slice(0, 4).map(offerWord)].join(', '), ...PLAIN, price_cents: c.price_cents, price_unit: (c.price_unit ?? 'day') as PriceUnit, max_guests: c.capacity ?? c.facts?.max_people ?? 500,
  images: c.photo ? [c.photo] : like ? [like.src] : [], ...(like ? { example: EXAMPLE } : {}), ...(c.photo && c.photo_from ? { credit: c.photo_from.name } : {}), url: c.url ?? `/find/b/${c.slug}`, cta: c.url ? 'Ask for dates on ajar.rent' : 'Ask for your dates' });

export interface Browsed { cards: ListCard[]; total: number; page: number; pages: number; taken: number; filters: Filter[]; /** with nothing found: a few of the same category */ near: ListCard[] }
// The whole list is read for every new set of filters: two at a time, so that a crawler on the filters never takes the connections a booking needs.
let busy = 0;
const line: Array<() => void> = [];
async function turn<T>(f: () => Promise<T>): Promise<T> {
  if (busy >= 2) { if (line.length >= 40) throw new Error('the list is busy'); await new Promise<void>((r) => { line.push(r); }); } else busy++;
  try { return await f(); } finally { const next = line.shift(); if (next) next(); else busy--; }
}
async function read(s: BrowseState, size: number): Promise<{ found: Found<Local & { capacity: number | null }>; cards: ListCard[] }> {
  const [own, cars, gone] = await Promise.all([catalogue().catch((): Own[] => []), fleet(), s.from && s.to ? rpc<string[]>('taken_slugs', { p_in: s.from, p_out: s.to }).catch((): string[] => []) : ([] as string[])]);
  const mine = own.flatMap((l) => { const type = typeOfOwn(l.category); return type && type !== 'car' ? [{ l, type }] : []; });   // every car is the partner's (the owner's rule)
  const found = await turn(() => rpc<Found<Local & { capacity: number | null }>>('browse', { p: { ...ask(s, size), extra: [...mine.map(({ l, type }) => ownRow(l, type, gone.includes(l.slug))), ...cars.map(carRow)] } }));
  const by = new Map<string, () => ListCard>([...cars.map((c) => [c.id, () => carCard(c)] as const), ...mine.map(({ l, type }) => [l.slug, () => ownCard(l, type)] as const)]);
  return { found, cards: found.items.flatMap((i) => ('c' in i ? [localCard(i.c)] : by.has(i.x) ? [by.get(i.x)!()] : [])) };
}
export const browse = (s: BrowseState, size = PAGE): Promise<Browsed> => cached(`browse:${size}:${JSON.stringify(s)}`, async () => {
  const { found, cards } = await read(s, size), page = Number(s.page ?? 1);
  const near = found.total ? [] : (await read(change({}, { type: s.type, where: s.where }), 6)).cards;
  return { cards, total: found.total, page, pages: Math.ceil(found.total / size), taken: found.taken, filters: filtersOf(s, found, torontoToday()), near };
});
/** How many there are of each of the five, everywhere: for the words of the page. */
export const counts = (): Promise<Record<string, number>> => cached('browse-counts', async () => (await read({}, 1)).found.type);
