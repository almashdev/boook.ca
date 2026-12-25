// What an amenity code is called on the site and in the app, and the icon it gets. A code we have no name for shows as
// its own words with a capital, so a new one never reads like code.
export type AmenityIcon = 'wifi' | 'car' | 'desk' | 'gym' | 'pool' | 'kitchen' | 'washer' | 'snow' | 'heat' | 'tv' | 'pet' | 'elevator' | 'balcony' | 'view' | 'fire' | 'grill' | 'crib' | 'access' | 'plug' | 'shield' | 'water' | 'check';
const LIST: Array<[codes: string, label: string, icon: AmenityIcon]> = [
  ['wifi|wi-fi|internet|fast wifi', 'Wifi', 'wifi'], ['parking|free parking', 'Parking', 'car'], ['workspace|desk|work desk', 'Desk for work', 'desk'], ['gym|fitness', 'Gym', 'gym'],
  ['pool|swimming pool', 'Pool', 'pool'], ['hot tub|hottub|jacuzzi', 'Hot tub', 'water'], ['sauna', 'Sauna', 'heat'], ['kitchen|full kitchen', 'Kitchen', 'kitchen'], ['dishwasher', 'Dishwasher', 'kitchen'],
  ['washer|laundry|washer dryer|washer/dryer', 'Washer and dryer', 'washer'], ['dryer', 'Dryer', 'washer'], ['ac|a/c|air conditioning|aircon', 'Air conditioning', 'snow'], ['heating', 'Heating', 'heat'],
  ['tv|smart tv', 'TV', 'tv'], ['pets|pet friendly|pets allowed', 'Pets welcome', 'pet'], ['elevator|lift', 'Elevator', 'elevator'], ['balcony', 'Balcony', 'balcony'], ['terrace|patio', 'Terrace', 'balcony'],
  ['view|lake view|city view|skyline view', 'View', 'view'], ['fireplace', 'Fireplace', 'fire'], ['bbq|grill', 'Barbecue', 'grill'], ['crib|cot', 'Crib', 'crib'],
  ['wheelchair|accessible|step free', 'Step-free access', 'access'], ['ev charger|ev charging', 'EV charger', 'plug'], ['security|concierge|doorman', 'Front desk', 'shield'], ['waterfront|beach', 'By the water', 'water']
];
const BY = new Map(LIST.flatMap(([codes, label, icon]) => codes.split('|').map((c) => [c, { label, icon }] as const)));
const key = (s: string) => s.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/^wi fi$/, 'wifi');
export interface Amenity { code: string; label: string; icon: AmenityIcon }
export function amenity(code: string): Amenity {
  const k = key(code), hit = BY.get(k);
  return { code, label: hit && !/^(lake|city|skyline) view$/.test(k) ? hit.label : `${k.charAt(0).toUpperCase()}${k.slice(1)}`, icon: hit?.icon ?? 'check' };
}
/** Each amenity once, by its label. */
export function amenities(codes: string[]): Amenity[] { const seen = new Set<string>(); return codes.filter((c) => c.trim()).map(amenity).filter((a) => !seen.has(a.label) && !!seen.add(a.label)); }
