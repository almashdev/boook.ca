import { dollars } from '../../lib/money.ts';

// The words for local businesses and people's own listings (REQ-119). The database keeps keys; every page, email and form
// takes its words from here.
export type Kind = 'stay' | 'boat' | 'jet_ski' | 'chauffeur' | 'car';
export type PublicKind = Exclude<Kind, 'car'>;
export const KINDS: Record<PublicKind, { path: string; plural: string; one: string; lead: string }> = {
  stay: { path: 'stays', plural: 'Small stays', one: 'stay', lead: 'Motels, inns, lodges, cottages and small hotels run by people who live nearby' },
  boat: { path: 'boats', plural: 'Boat rentals', one: 'boat', lead: 'Pontoons, fishing boats, charters and paddle boats from local companies' },
  jet_ski: { path: 'jet-skis', plural: 'Jet ski rentals', one: 'jet ski', lead: 'Jet skis by the hour or the day from local companies' },
  chauffeur: { path: 'chauffeurs', plural: 'Chauffeurs', one: 'chauffeur', lead: 'Limousines, black SUVs and airport cars with a driver' }
};
export const kindOf = (path: string): PublicKind | null => (Object.keys(KINDS) as PublicKind[]).find((k) => KINDS[k].path === path) ?? null;
export const REGIONS: Record<string, string> = { ON: 'Ontario', QC: 'Quebec', BC: 'British Columbia', AB: 'Alberta', MB: 'Manitoba', SK: 'Saskatchewan', NS: 'Nova Scotia', NB: 'New Brunswick', PE: 'Prince Edward Island', NL: 'Newfoundland and Labrador', YT: 'Yukon', NT: 'Northwest Territories', NU: 'Nunavut' };
const OFFERS: Record<string, string> = { wifi: 'Wi-Fi', hot_tub: 'Hot tub', bbq: 'Barbecue', suv: 'SUV', jet_ski: 'Jet skis', kayak: 'Kayaks', canoe: 'Canoes', pontoon: 'Pontoon boats', fishing_boat: 'Fishing boats', speedboat: 'Speedboats', paddleboard: 'Paddleboards', sedan: 'Sedans', stretch: 'Stretch limousines', sprinter: 'Sprinter vans',
  airport: 'Airport rides', wedding: 'Weddings', corporate: 'Business travel', pets: 'Pets welcome', waterfront: 'On the water', parking: 'Free parking' };
const sentence = (k: string) => { const t = k.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
export const offerWord = (k: string): string => OFFERS[k] ?? sentence(k);
export const styleWord = (k: string): string => (k === 'owner' ? 'Listed by its owner' : k === 'bed_and_breakfast' ? 'Bed and breakfast' : sentence(k));
export const UNITS = ['night', 'hour', 'day', 'week', 'trip'] as const;
export const priceText = (cents: number | null, unit: string | null): string | null => (cents ? `From ${dollars(cents)} ${unit === 'hour' ? 'an' : 'a'} ${unit ?? 'day'}` : null);
export const placeText = (town: string | null, region: string): string => [town, REGIONS[region] ?? region].filter(Boolean).join(', ');
/** The state of a person's own listing. */
export const statusWord = (s: string, kind: string): string => (kind === 'car' && s === 'live' ? 'With our car partner' : ({ live: 'On the site', review: 'We are checking it', hidden: 'Hidden', declined: 'Needs a change: save it and we look again', blocked: 'Taken off by our team: write to us' } as Record<string, string>)[s] ?? s);
/** The credit the open map data asks for, shown wherever its facts are. */
export const CREDIT = 'Business facts from Overture Maps Foundation (overturemaps.org) and each business\'s own website.';

/** A page title of 20 to 60 characters, never cut inside a word. */
export function titleOf(...tries: string[]): string {
  const fit = tries.find((t) => t.length >= 20 && t.length <= 60);
  if (fit) return fit;
  const t = tries.at(-1)!;
  return t.length > 60 ? t.slice(0, 60).replace(/[\s,]+\S*$/, '') : `${t} on BOOOK: Ask for Dates`.slice(0, 60);
}
export const descriptionOf = (t: string): string => (t.length > 160 ? `${t.slice(0, 158).replace(/[\s,.]+\S*$/, '')}.` : t);
