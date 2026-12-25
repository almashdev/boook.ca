import 'server-only';
import { FLEET_CREDIT } from '@almash/kit/fleet-source';
import type { Card } from '@/features/site/Marketplace';
import { KINDS, offerWord, placeText, styleWord, type PublicKind } from '@/features/supply/words';
import type { PriceUnit } from '@/lib/money';
import { fleet } from './fleet';
import { catalogue, settings } from './public';
import { findList, type Card as Local } from './supply';

// Everything on /book and in the app's list: our own listings, local businesses near Toronto (REQ-119) and the whole car fleet.
const NEAR = { lat: 43.7, lng: -79.4 }, CATEGORY: Record<PublicKind, string> = { stay: 'property', boat: 'boat', jet_ski: 'boat', chauffeur: 'chauffeur' };
const localCard = (c: Local): Card => ({ slug: `local-${c.id}`, category: CATEGORY[c.kind], title: c.title, location: placeText(c.town, c.region), market: c.town === 'Toronto' ? 'Toronto' : 'GTA',
  description: [c.title === c.business ? styleWord(c.style) : c.business, ...c.offers.slice(0, 5).map(offerWord)].join(', '), price_cents: c.price_cents, price_unit: (c.price_unit ?? 'day') as PriceUnit, max_guests: 500,
  images: c.photo ? [c.photo] : [], available: true, url: c.url ?? `/find/b/${c.slug}`, cta: c.url ? 'Ask for dates on ajar.rent' : 'Ask for your dates' });
/** A few of each kind first, then the rest, so the first screen shows what there is. */
export function mixed(groups: Card[][], first = 3): Card[] { return [...groups.flatMap((g) => g.slice(0, first)), ...groups.flatMap((g) => g.slice(first))]; }

export async function bookCards(): Promise<{ cards: Card[]; cars: number; categories: Array<{ id: string; label: string }> }> {
  const kinds = Object.keys(KINDS) as PublicKind[];
  const [own, all, s, ...local] = await Promise.all([catalogue().catch(() => []), fleet(), settings(), ...kinds.map((kind) => findList({ kind, ...NEAR, size: 48 }).then((r) => r.items, () => []))]);
  // every car of the CarmaCars fleet, with its price and photo as they are there now; its button opens the car on CarmaCars.ca
  const cars: Card[] = all.map((c) => ({ slug: c.id, category: 'vehicle', title: c.name, location: c.area ?? 'Toronto', market: c.area && c.area !== 'Toronto' ? 'GTA' : 'Toronto', description: `${[c.seats ? `${c.seats} seats` : null, c.transmission, c.fuel, `${c.km_per_day} km a day included`].filter(Boolean).join(', ')}. ${FLEET_CREDIT}.`,
    price_cents: Math.round(c.daily_cad * 100), price_unit: 'day', max_guests: c.seats ?? 5, images: c.photo ? [c.photo] : [], available: true, url: c.book_url, cta: 'See this car on CarmaCars.ca' }));
  const mine: Card[] = own.map((l) => ({ slug: l.slug, category: l.category, title: l.title, location: l.location, market: l.market, description: l.description, price_cents: l.price_cents, price_unit: l.price_unit, max_guests: l.max_guests, images: l.images.slice(0, 1), available: l.available }));
  return { cards: [...mine, ...mixed([cars, ...(local as Local[][]).map((g) => g.map(localCard))])], cars: cars.length, categories: [...s.categories, { id: 'chauffeur', label: 'Chauffeurs' }] };
}
