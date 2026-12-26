import { factLines, type Facts } from '@almash/kit/supply';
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
export const offerWord = (k: string): string => (Object.hasOwn(OFFERS, k) ? OFFERS[k]! : sentence(k));
/** The same word inside a sentence: "hot tub", but "SUV", "EV charging" and "Wi-Fi" keep their capitals. */
export const offerInText = (k: string): string => offerWord(k).split(' ').map((w) => (/^[A-Z][a-z]+$/.test(w) ? w.toLowerCase() : w)).join(' ');
export const styleWord = (k: string): string => (k === 'owner' ? 'Listed by its owner' : k === 'bed_and_breakfast' ? 'Bed and breakfast' : sentence(k));
export const UNITS = ['night', 'hour', 'day', 'week', 'trip'] as const;
export const priceText = (cents: number | null, unit: string | null): string | null => (cents ? `From ${dollars(cents)} ${unit === 'hour' ? 'an' : 'a'} ${unit ?? 'day'}` : null);
const upper = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** "From $90 to $200 a night, in the 14 listings here that show a nightly price." */
export const rangeText = (r: { unit: string; n: number; low: number; high: number }): string => upper(`${r.low === r.high ? dollars(r.low) : `from ${dollars(r.low)} to ${dollars(r.high)}`} ${r.unit === 'hour' ? 'an' : 'a'} ${r.unit}, in the ${r.n.toLocaleString('en-CA')} listings here that show a price by the ${r.unit}.`);
export const placeText = (town: string | null, region: string): string => [town, REGIONS[region] ?? region].filter(Boolean).join(', ');
/** The state of a person's own listing. */
/** What the owner of a car agrees to when they post it; the same words go to the partner with the car. */
export const CAR_AGREE = 'I agree that you send it to CarmaCars.ca, the partner that rents out every car on this site. Their team contacts me to approve it.';
/** How far a car is at the partner (0122). */
export const CAR_STATES = ['received', 'in_review', 'live', 'closed'];
const carWord = (partner: string | null | undefined): string => ({ in_review: 'Our car partner is checking it', live: 'On CarmaCars.ca', closed: 'Our car partner did not take it, or it is no longer listed there' } as Record<string, string>)[partner ?? ''] ?? 'With our car partner';
export const statusWord = (s: string, kind: string, partner?: string | null): string => (kind === 'car' && s === 'live' ? carWord(partner) : ({ live: 'On the site', review: 'We are checking it', hidden: 'Hidden', declined: 'Needs a change: save it and we look again', blocked: 'Taken off by our team: write to us' } as Record<string, string>)[s] ?? s);
/** The credit the open map data asks for, shown wherever its facts are. */
export const CREDIT = 'Business facts from Overture Maps Foundation (overturemaps.org), Quebec\'s tourism registry (SIT Québec, donneesquebec.ca, CC BY 4.0, shortened by us) and each business\'s own website.';
/** Where the facts on a page come from: the public registry, their own website, or both. */
export const factsFrom = (b: { registry: boolean; checked_at: string | null }): string => (!b.registry ? 'their own website' : b.checked_at ? 'Quebec\'s public tourism registry and their own website' : 'Quebec\'s public tourism registry');

/** A page title of 20 to 60 characters, never cut inside a word. */
export function titleOf(...tries: string[]): string {
  const fit = tries.find((t) => t.length >= 20 && t.length <= 60);
  if (fit) return fit;
  const t = tries.at(-1)!;
  return t.length > 60 ? t.slice(0, 60).replace(/[\s,]+\S*$/, '') : `${t} on BOOOK: Ask for Dates`.slice(0, 60);
}
/** At most 160 characters, ended after a whole sentence when one fits, else after a whole word. */
export function descriptionOf(t: string): string {
  if (t.length <= 160) return t;
  const cut = t.slice(0, 160), end = cut.lastIndexOf('. ');
  return end >= 70 ? cut.slice(0, end + 1) : `${t.slice(0, 158).replace(/[\s,.]+\S*$/, '')}.`;
}
/** The facts that help to choose, short enough for a card: kinds of home, bedrooms, the season. */
export const factWords = (f: Facts | null | undefined): string[] => factLines(f).filter(([k]) => ['Kinds of place', 'Bedrooms', 'Open'].includes(k)).map(([k, v]) => (k === 'Bedrooms' ? `${v} ${v === '1' ? 'bedroom' : 'bedrooms'}` : k === 'Open' ? `open ${v.charAt(0).toLowerCase() === 'a' ? 'all year' : v}` : v.toLowerCase()));

/** What a request asks beside the dates and who is asking, by kind: the same on the site and in the app. The business gets these, never the name, email or phone. */
export interface Need { key: string; label: string; type: 'time' | 'number' | 'text' | 'choice'; required?: boolean; choices?: string[] }
export const NEEDS: Record<PublicKind, Need[]> = {
  stay: [{ key: 'arrival', label: 'Arrival time (optional)', type: 'time' }, { key: 'pets', label: 'Pets coming (optional)', type: 'text' }, { key: 'occasion', label: 'What brings you (optional)', type: 'text' }],
  boat: [{ key: 'start_time', label: 'Start time', type: 'time', required: true }, { key: 'hours', label: 'How many hours (optional)', type: 'number' }, { key: 'driver_age', label: 'Age of the driver', type: 'number', required: true }, { key: 'operator_card', label: 'Boat operator card (optional)', type: 'choice', choices: ['Yes', 'No', 'Not sure'] }],
  jet_ski: [{ key: 'start_time', label: 'Start time', type: 'time', required: true }, { key: 'hours', label: 'How many hours (optional)', type: 'number' }, { key: 'driver_age', label: 'Age of the rider', type: 'number', required: true }, { key: 'operator_card', label: 'Boat operator card (optional)', type: 'choice', choices: ['Yes', 'No', 'Not sure'] }],
  chauffeur: [{ key: 'pickup_time', label: 'Pick-up time', type: 'time', required: true }, { key: 'pickup_area', label: 'Pick-up area (town or neighbourhood)', type: 'text', required: true }, { key: 'dropoff_area', label: 'Going to (optional)', type: 'text' }, { key: 'hours', label: 'How many hours (optional)', type: 'number' }, { key: 'occasion', label: 'Occasion (optional)', type: 'text' }]
};
