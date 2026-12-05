// What BOOOK's grid pages say (REQ-071). Every item is a plain description of the thing itself, with no price, size or
// availability claim: those live on the listings. A place BOOOK does not work in yet is "coming soon".
import type { Brand, CompareGroup, Dim, Family, Item, UseCase } from './engine.ts';
import type { Place } from './places.ts';

const item = (slug: string, name: string, text: string, blurb: string, facts: Array<[string, string]>, tips: string[], aliases?: string[]): Item => ({ slug, name, text, blurb, facts, tips, aliases });
const any = (slug: string, name: string): Item => item(slug, name, '', '', [], []);

export const TYPES: Item[] = [
  item('apartment', 'Apartments', 'apartments', 'An apartment is one home inside a larger building, reached through a shared entrance.', [['Where it sits', 'A floor of a larger building'], ['Shared spaces', 'Hallways, lifts and a lobby']], ['Ask whether the building allows stays of your length.', 'Check how you get in and where guests park.'], ['flat', 'flats']),
  item('condo', 'Condos', 'condos', 'A condo is a suite in a building where each suite has its own owner and the building shares its amenities.', [['Where it sits', 'A suite in a condominium building'], ['Shared spaces', 'Often a gym, a lobby or a party room']], ['Condo buildings can set their own rules for short stays, so ask before you book.', 'Shared amenities may need a key fob.'], ['condominium', 'condominiums']),
  item('house', 'Houses', 'houses', 'A house is a whole home on its own lot with its own entrance.', [['Where it sits', 'On its own lot'], ['Shared spaces', 'None with other households']], ['Ask who looks after the yard and snow.', 'Check how many cars fit in the drive.'], ['home', 'homes']),
  item('cottage', 'Cottages', 'cottages', 'A cottage is a small house, often near a lake or in the country, used for getaways.', [['Where it sits', 'Often near water or in a rural area'], ['Season', 'Some are open only part of the year']], ['Ask about heating and water in the cold months.', 'Check the road and the drive in winter.'], ['cabin', 'cabins']),
  item('loft', 'Lofts', 'lofts', 'A loft is an open-plan home with high ceilings, often in a converted warehouse or office building.', [['Layout', 'One large open space'], ['Light', 'Often tall windows']], ['An open plan has few doors, so ask about sleeping spaces.', 'Check the noise from the street.']),
  item('townhouse', 'Townhouses', 'townhouses', 'A townhouse is a multi-storey home that shares side walls with its neighbours and has its own front door.', [['Where it sits', 'In a row of attached homes'], ['Layout', 'Several floors joined by stairs']], ['Stairs matter if you travel with young children or luggage.', 'Ask where visitors can park.'], ['town-home', 'rowhouse']),
  item('villa', 'Villas', 'villas', 'A villa is a large detached home, usually with grounds and room for a group.', [['Where it sits', 'On its own grounds'], ['Group size', 'Built for larger parties']], ['Ask how many guests the home is set up to sleep.', 'Check the house rules for events.'])
];
export const BEDS: Item[] = [
  any('any-size', 'Any size'),
  item('studio', 'Studio', 'studio', 'A studio has one main room that holds the bed and the living space.', [['Bedrooms', 'None, one open room']], ['Good for one or two guests.']),
  item('1-bedroom', '1 bedroom', '1-bedroom', 'A one-bedroom home has one closed bedroom and a separate living space.', [['Bedrooms', '1']], ['Check whether the living space has a sofa bed.']),
  item('2-bedroom', '2 bedrooms', '2-bedroom', 'A two-bedroom home has two closed bedrooms and shared living space.', [['Bedrooms', '2']], ['Check bed sizes before you book.']),
  item('3-bedroom', '3 bedrooms', '3-bedroom', 'A three-bedroom home has three closed bedrooms and suits families or small groups.', [['Bedrooms', '3']], ['Ask how many bathrooms there are.']),
  item('4-bedroom', '4 bedrooms', '4-bedroom', 'A four-bedroom home has four closed bedrooms and suits larger families or teams.', [['Bedrooms', '4']], ['Ask how guests share bathrooms.']),
  item('5-bedroom', '5 bedrooms', '5-bedroom', 'A five-bedroom home has five closed bedrooms and suits large groups.', [['Bedrooms', '5']], ['Ask about the house rules for groups.'])
];
export const LENGTHS: Item[] = [
  any('any-length', 'Any stay length'),
  item('nightly', 'By the night', 'for nightly stays', 'A nightly stay is booked one night at a time, from a single night upward.', [['Booked by', 'The night']], ['Check the minimum nights on the listing.'], ['short-stay', 'short-term']),
  item('weekly', 'By the week', 'for weekly stays', 'A weekly stay is booked for seven nights or a few weeks.', [['Booked by', 'The week']], ['Ask whether cleaning is included during the stay.']),
  item('monthly', 'By the month', 'for monthly stays', 'A monthly stay is booked for one month or more and is priced by the month.', [['Booked by', 'The month']], ['Ask which utilities and internet are included.'], ['month-to-month']),
  item('long-term', 'Long term', 'for long-term stays', 'A long-term stay runs for several months and is meant for living in the home, not visiting.', [['Booked by', 'The month, for several months']], ['Ask how the stay ends and how notice works.'], ['extended-stay'])
];
export const AMENITIES: Item[] = [
  any('any-amenity', 'Any amenity'),
  item('parking', 'Parking', 'with parking', 'Parking means a space for a car comes with the home, in a garage, a drive or a building lot.', [['What to ask', 'Where the space is and how many cars fit']], ['Ask whether the space is covered.'], ['parking-included']),
  item('pets', 'Pets allowed', 'that allow pets', 'A pet-friendly home accepts animals under its own house rules.', [['What to ask', 'Which pets, how many and any fee']], ['Ask about size and breed limits before you book.'], ['pet-friendly', 'dog-friendly']),
  item('pool', 'Pool', 'with a pool', 'A home with a pool has a pool for guests, indoors or outdoors, shared or private.', [['What to ask', 'Whether it is private and which months it is open']], ['Ask about safety rules and fencing.'], ['swimming-pool']),
  item('workspace', 'Workspace', 'with a workspace', 'A workspace means a desk and a chair set up for working during the stay.', [['What to ask', 'Desk, chair and internet speed']], ['Ask for the internet speed in writing if you need calls.'], ['desk', 'home-office']),
  item('ev-charger', 'EV charger', 'with an EV charger', 'An EV charger lets guests charge an electric car at the home.', [['What to ask', 'Plug type and who pays for power']], ['Match the plug type to your car before you book.'], ['electric-car-charging', 'ev-charging'])
];
const STAYS: Family = {
  slug: 'stays', name: 'Stays', dims: [{ id: 'type', label: 'Property type', items: TYPES }, { id: 'beds', label: 'Bedrooms', items: BEDS }, { id: 'length', label: 'Stay length', items: LENGTHS }, { id: 'amenity', label: 'Amenity', items: AMENITIES }] as Dim[],
  phrase: (s) => [s[1]?.text, s[0]!.text, s[3]?.text, s[2]?.text].filter(Boolean).join(' '), cta: { label: 'Browse stays', href: '/book' }
};
export const SERVICES: Item[] = [
  item('management', 'Property management', 'property management', 'Property management means a team looks after a home for its owner: guests, cleaning and upkeep.', [['For', 'Property owners']], ['Ask what the owner still decides.'], ['property-managers']),
  item('listing', 'Listing and bookings', 'listing and booking help', 'Listing help means the home is photographed, described and put in front of guests, and bookings are handled for the owner.', [['For', 'Property owners']], ['Ask how bookings and payouts are reported.'], ['rental-listing'])
];
const MANAGE: Family = {
  slug: 'manage', name: 'For owners', dims: [{ id: 'service', label: 'Service', items: SERVICES }, { id: 'type', label: 'Property type', items: TYPES }] as Dim[],
  phrase: (s) => `${s[0]!.text}${s[1] ? ` for ${s[1].text.replace(/s$/, '')} owners` : ''}`, cta: { label: 'List your property', href: '/list-your-property' }
};
export const USE_CASES: UseCase[] = [
  { slug: 'corporate', name: 'Corporate', audience: 'corporate stays', blurb: 'Companies book homes for staff on assignment who need a kitchen and a place to work.', tips: ['Ask for an invoice that names the company.', 'Choose a home near the office or the transit line.'] },
  { slug: 'relocation', name: 'Relocation', audience: 'people relocating', blurb: 'People moving to a new city rent a home for a month or more while they look for a permanent one.', tips: ['Book a month, then extend if the search takes longer.', 'Ask about utilities and internet.'] },
  { slug: 'insurance-stay', name: 'Insurance stay', audience: 'insurance stays', blurb: 'After a loss at home, an insurer may cover a temporary home while repairs are done.', tips: ['Ask your adjuster what the policy covers before you choose a home.', 'Keep the invoice and the dates for your claim.'] },
  { slug: 'family', name: 'Family', audience: 'families', blurb: 'Families look for several bedrooms, a kitchen and space for children to play.', tips: ['Count beds, not only bedrooms.', 'Ask about stairs, fences and a quiet street.'] },
  { slug: 'film-crew', name: 'Film crew', audience: 'film crews', blurb: 'Crews on a shoot need beds for several people, parking for vehicles and a place to store gear.', tips: ['Ask about parking for vans and about noise rules.', 'Agree on the dates early, as shoots move.'] },
  { slug: 'renovation', name: 'Renovation', audience: 'households displaced by renovation', blurb: 'Households leave their home while a renovation is done and need a comfortable place for the weeks it takes.', tips: ['Plan for a few extra weeks in case the work runs long.', 'Ask whether you can extend without moving.'] }
];
export const COMPARE: CompareGroup[] = [
  { slug: 'stay-options', name: 'Stay options', subject: 'stay option', items: [
    item('monthly-rental', 'Monthly rental', 'a monthly rental', 'A monthly rental is a home booked by the month, with a kitchen and space to live in.', [['Booked by', 'The month'], ['Kitchen', 'Usually in the home'], ['Cleaning', 'Set by the host']], []),
    item('hotel-stay', 'Hotel stay', 'a hotel stay', 'A hotel stay is a room booked by the night in a building run by a hotel company.', [['Booked by', 'The night'], ['Kitchen', 'Varies by room'], ['Cleaning', 'Usually daily']], []),
    item('nightly-rental', 'Nightly rental', 'a nightly rental', 'A nightly rental is a whole home booked by the night.', [['Booked by', 'The night'], ['Kitchen', 'Usually in the home'], ['Cleaning', 'Set by the host']], []),
    item('lease', 'Long-term lease', 'a long-term lease', 'A lease is a contract to rent a home for a year or more.', [['Booked by', 'A contract term'], ['Kitchen', 'In the home'], ['Cleaning', 'By the tenant']], [])
  ] },
  { slug: 'furnishing', name: 'Furnishing', subject: 'furnishing', items: [
    item('furnished', 'Furnished', 'furnished', 'A furnished home comes with beds, a sofa, a table and usually kitchen basics.', [['Beds', 'Provided'], ['Move in', 'With bags only']], []),
    item('unfurnished', 'Unfurnished', 'unfurnished', 'An unfurnished home is empty and the tenant brings every piece of furniture.', [['Beds', 'Brought by the tenant'], ['Move in', 'With a moving truck']], [])
  ] },
  { slug: 'property-types', name: 'Property types', subject: 'property type', items: TYPES }
];

const GTA = new Set(['toronto', 'brampton', 'mississauga', 'caledon', 'ajax', 'pickering', 'oshawa', 'whitby', 'clarington', 'scugog', 'uxbridge', 'brock', 'burlington', 'halton hills', 'milton', 'oakville', 'aurora', 'east gwillimbury', 'georgina', 'king', 'markham', 'newmarket', 'richmond hill', 'vaughan', 'whitchurch-stouffville', 'stouffville']);
const ON = '08';
export const serve = (p: Place): { served: boolean; line: string } => {
  const served = p.country === 'CA' && p.admin1 === ON && p.feature === 'city' && GTA.has(p.name.toLowerCase());
  if (served) return { served, line: `BOOOK works across Toronto and the Greater Toronto Area, which includes ${p.name}. See the stays that are open now on the book page.` };
  const home = p.country === 'CA' && p.admin1 === ON ? 'Ontario' : p.feature === 'country' ? p.name : p.countryName;
  return { served, line: `BOOOK works across Toronto and the Greater Toronto Area today. ${p.name} is coming soon, and a stay request for ${home} is read by a person.` };
};
export const BOOOK: Brand = { name: 'BOOOK', families: [STAYS, MANAGE], useCases: USE_CASES, compare: COMPARE, serve, about: 'BOOOK rents and manages short-term and monthly stays in Toronto and the GTA, and property owners can have their homes listed and managed.', cta: { label: 'Browse stays', href: '/book' } };
