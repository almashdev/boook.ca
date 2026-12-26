// What BOOOK's grid pages say (REQ-071). Every item is a plain description of the thing itself, with no price, size or
// availability claim: those live on the listings. A place BOOOK does not work in yet is "coming soon".
import type { Brand, CompareGroup, Dim, Family, Item, UseCase } from './engine.ts';
import type { Place } from './places.ts';

const item = (slug: string, name: string, text: string, blurb: string, facts: Array<[string, string]>, tips: string[], aliases?: string[]): Item => ({ slug, name, text, blurb, facts, tips, aliases });
const any = (slug: string, name: string): Item => item(slug, name, '', '', [], []);

// One line per item: slug, name, how it reads in a phrase, a plain sentence about the thing, one fact, one tip, synonyms.
const S = (slug: string, name: string, text: string, blurb: string, fact: [string, string], tip: string, aliases?: string[]): Item => item(slug, name, text, blurb, [fact], [tip], aliases);

// ---- the choices in fewer words, for the title of a page with many of them ----
const FEW: Record<string, string> = {
  studio: 'studio', '1-bedroom': '1-bed', '2-bedroom': '2-bed', '3-bedroom': '3-bed', '4-bedroom': '4-bed', nightly: 'nightly', weekly: 'weekly', monthly: 'monthly', hourly: 'hourly', daily: 'daily', 'long-term': 'long-term',
  pets: 'pets', wifi: 'wifi', 'full-kitchen': 'kitchen', 'washer-dryer': 'laundry', bbq: 'BBQ', 'air-conditioning': 'AC', 'wheelchair-access': 'step-free', 'private-entrance': 'own door', 'games-room': 'games', 'home-theatre': 'cinema',
  'up-to-6': 'up to 6', '7-to-12': '7 to 12', '13-to-25': '13 to 25', '26-plus': '26 or more', 'with-captain': 'captain', 'sound-system': 'sound', 'swim-platform': 'swim deck', galley: 'galley', 'boat-bbq': 'BBQ', 'water-toys': 'toys', 'life-jackets': 'life vests',
  'unlimited-km': 'no km limit', 'airport-pickup': 'airport', 'winter-tires': 'snow tires', 'second-driver': '2 drivers', 'stretch-limo': 'limo', 'sprinter-van': 'sprinter', 'meet-and-greet': 'meet and greet', 'wheelchair-van': 'step-free',
  'hourly-chauffeur': 'chauffeur by the hour', 'point-to-point': 'point to point', 'wedding-car': 'wedding chauffeur', 'corporate-travel': 'corporate chauffeur', 'night-out': 'night out chauffeur', 'city-tour': 'chauffeured tour', 'event-shuttle': 'event shuttle', 'airport-transfer': 'airport transfer'
};
/** and in fewer still, for four choices, an occasion and a long place name in one title */
const TINY: Record<string, string> = {
  apartment: 'apartment', 'basement-suite': 'basement', townhouse: 'townhouse', farmhouse: 'farmhouse', 'executive-suite': 'executive', 'waterfront-home': 'lake home', 'guest-suite': 'guest suite', seasonal: 'season', 'long-term': 'long', 'ev-charger': 'EV', 'full-kitchen': 'cook', 'private-entrance': 'own door', workspace: 'desk', fireplace: 'fire', 'air-conditioning': 'AC', waterfront: 'on water',
  pontoon: 'pontoon', 'fishing-boat': 'fisher', 'cabin-cruiser': 'cruiser', 'party-boat': 'party boat', 'wake-boat': 'wake boat', 'up-to-6': '1-6', '7-to-12': '7-12', '13-to-25': '13-25', '26-plus': '26+', overnight: 'night', 'half-day': 'half day', 'fishing-gear': 'rods', 'water-toys': 'toys', 'life-jackets': 'vests', decorations: 'decor', 'swim-platform': 'swim', 'with-captain': 'crew',
  'unlimited-km': 'no limit', 'child-seat': 'kid seat', 'no-deposit': 'low hold', 'winter-tires': 'snow', 'roof-rack': 'rack', 'airport-pickup': 'airport',
  'airport-transfer': 'airport ride', 'hourly-chauffeur': 'hourly driver', 'point-to-point': 'A to B ride', 'wedding-car': 'wedding car', 'corporate-travel': 'work driver', 'night-out': 'night out car', 'city-tour': 'city tour', 'event-shuttle': 'shuttle', 'luxury-sedan': 'lux sedan', 'return-trip': 'return', 'meet-and-greet': 'greeter', refreshments: 'drinks', 'extra-stops': 'stops'
};
const tiny = (i: Item): string => TINY[i.slug] ?? few(i).replace(/ (?:rentals|cars?|trucks?)$/, '');
const few = (i: Item): string => FEW[i.slug] ?? (/^[A-Z][a-z]/.test(i.name) ? i.name.charAt(0).toLowerCase() + i.name.slice(1) : i.name);
/** "2-bed condo rentals, pool, weekly", then the same without "rentals". */
const fewer = (head: (s: Item[]) => string) => (s: Item[]): string[] => {
  const rest = s.slice(1).filter((i) => i.text && !/^(studio|\d-bedroom)$/.test(i.slug)).map(few), h = head(s), bare = h.replace(/ rentals$/, '');
  return [...new Set([[h, ...rest].join(', '), [bare, ...rest].join(', '), [[...(/^(studio|\d-bedroom)$/.test(s[1]?.slug ?? '') ? [few(s[1]!)] : []), tiny(s[0]!)].join(' '), ...s.slice(1).filter((i) => i.text && !/^(studio|\d-bedroom)$/.test(i.slug)).map(tiny)].join(', ')])];
};

// ---- stays: every kind of property for rent ----
export const TYPES: Item[] = [
  item('apartment', 'Apartments', 'apartments', 'An apartment is one home inside a larger building, reached through a shared entrance.', [['Where it sits', 'A floor of a larger building'], ['Shared spaces', 'Hallways, lifts and a lobby']], ['Ask whether the building allows stays of your length.', 'Check how you get in and where guests park.'], ['flat', 'flats']),
  item('condo', 'Condos', 'condos', 'A condo is a suite in a building where each suite has its own owner and the building shares its amenities.', [['Where it sits', 'A suite in a condominium building'], ['Shared spaces', 'Often a gym, a lobby or a party room']], ['Condo buildings can set their own rules for short stays, so ask before you book.', 'Shared amenities may need a key fob.'], ['condominium', 'condominiums']),
  item('house', 'Houses', 'houses', 'A house is a whole home on its own lot with its own entrance.', [['Where it sits', 'On its own lot'], ['Shared spaces', 'None with other households']], ['Ask who looks after the yard and snow.', 'Check how many cars fit in the drive.'], ['home', 'homes']),
  item('cottage', 'Cottages', 'cottages', 'A cottage is a small house, often near a lake or in the country, used for getaways.', [['Where it sits', 'Often near water or in a rural area'], ['Season', 'Some are open only part of the year']], ['Ask about heating and water in the cold months.', 'Check the road and the drive in winter.'], ['cabin', 'cabins']),
  item('loft', 'Lofts', 'lofts', 'A loft is an open-plan home with high ceilings, often in a converted warehouse or office building.', [['Layout', 'One large open space'], ['Light', 'Often tall windows']], ['An open plan has few doors, so ask about sleeping spaces.', 'Check the noise from the street.']),
  item('townhouse', 'Townhouses', 'townhouses', 'A townhouse is a multi-storey home that shares side walls with its neighbours and has its own front door.', [['Where it sits', 'In a row of attached homes'], ['Layout', 'Several floors joined by stairs']], ['Stairs matter if you travel with young children or luggage.', 'Ask where visitors can park.'], ['town-home', 'rowhouse']),
  S('basement-suite', 'Basement suites', 'basement suites', 'A basement suite is a self-contained home on the lower level of a house, with its own entrance.', ['Where it sits', 'The lower level of a house'], 'Ask about natural light and how sound travels from the floors above.', ['basement-apartment', 'basement-apartments']),
  S('bungalow', 'Bungalows', 'bungalows', 'A bungalow is a house with its living space on one floor.', ['Layout', 'One floor, no stairs between rooms'], 'Ask whether there are steps at the front door.'),
  S('duplex', 'Duplexes', 'duplexes', 'A duplex is a building with two homes, one on each floor or side by side.', ['Where it sits', 'One of two homes in a building'], 'Ask which parts of the yard guests may use.'),
  S('guest-suite', 'Guest suites', 'guest suites', 'A guest suite is a private room or small home set up for visitors, with its own bathroom.', ['Layout', 'A bedroom and a bathroom, sometimes a kitchenette'], 'Ask whether the entrance is private.'),
  S('farmhouse', 'Farmhouses', 'farmhouses', 'A farmhouse is a country home on farmland, usually with a large kitchen and space to gather.', ['Where it sits', 'On rural land'], 'Ask how far the nearest shops are.'),
  S('tiny-home', 'Tiny homes', 'tiny homes', 'A tiny home is a small home built to use space well, often on its own plot.', ['Size', 'A single small structure'], 'Ask how storage and the bathroom are arranged.', ['tiny-house']),
  S('executive-suite', 'Executive suites', 'executive suites', 'An executive suite is a furnished home set up for business travel, with a workspace and a full kitchen.', ['Set up for', 'Longer business stays'], 'Ask for an invoice that names the company.'),
  S('waterfront-home', 'Waterfront homes', 'waterfront homes', 'A waterfront home sits on a lake, river or bay, so the water is a short walk from the door.', ['Where it sits', 'On or beside the water'], 'Ask about the dock, the beach and any water safety rules.', ['lakefront-home', 'lakeside-home'])
];
export const BEDS: Item[] = [
  any('any-size', 'Any size'),
  item('studio', 'Studio', 'studio', 'A studio has one main room that holds the bed and the living space.', [['Bedrooms', 'None, one open room']], ['Good for one or two guests.']),
  item('1-bedroom', '1 bedroom', '1-bedroom', 'A one-bedroom home has one closed bedroom and a separate living space.', [['Bedrooms', '1']], ['Check whether the living space has a sofa bed.']),
  item('2-bedroom', '2 bedrooms', '2-bedroom', 'A two-bedroom home has two closed bedrooms and shared living space.', [['Bedrooms', '2']], ['Check bed sizes before you book.']),
  item('3-bedroom', '3 bedrooms', '3-bedroom', 'A three-bedroom home has three closed bedrooms and suits families or small groups.', [['Bedrooms', '3']], ['Ask how many bathrooms there are.']),
  item('4-bedroom', '4 bedrooms', '4-bedroom', 'A four-bedroom home has four closed bedrooms and suits larger families or teams.', [['Bedrooms', '4']], ['Ask how guests share bathrooms.'])
];
export const LENGTHS: Item[] = [
  any('any-length', 'Any stay length'),
  item('nightly', 'By the night', 'for nightly stays', 'A nightly stay is booked one night at a time, from a single night upward.', [['Booked by', 'The night']], ['Check the minimum nights on the listing.'], ['short-stay', 'short-term']),
  item('weekend', 'Weekend', 'for weekend stays', 'A weekend stay runs from a Friday or Saturday to a Sunday or Monday.', [['Booked by', 'The weekend']], ['Weekend dates fill first, so ask early.'], ['weekend-getaway']),
  item('weekly', 'By the week', 'for weekly stays', 'A weekly stay is booked for seven nights or a few weeks.', [['Booked by', 'The week']], ['Ask whether cleaning is included during the stay.']),
  item('monthly', 'By the month', 'for monthly stays', 'A monthly stay is booked for one month or more and is priced by the month.', [['Booked by', 'The month']], ['Ask which utilities and internet are included.'], ['month-to-month']),
  item('seasonal', 'Seasonal', 'for seasonal stays', 'A seasonal stay covers a whole season, such as a summer at the lake or a winter in the city.', [['Booked by', 'The season']], ['Ask which months the home is open.']),
  item('long-term', 'Long term', 'for long-term stays', 'A long-term stay runs for several months and is meant for living in the home, not visiting.', [['Booked by', 'The month, for several months']], ['Ask how the stay ends and how notice works.'], ['extended-stay'])
];
export const AMENITIES: Item[] = [
  any('any-amenity', 'Any amenity'),
  item('parking', 'Parking', 'with parking', 'Parking means a space for a car comes with the home, in a garage, a drive or a building lot.', [['What to ask', 'Where the space is and how many cars fit']], ['Ask whether the space is covered.'], ['parking-included']),
  item('pets', 'Pets allowed', 'that allow pets', 'A pet-friendly home accepts animals under its own house rules.', [['What to ask', 'Which pets, how many and any fee']], ['Ask about size and breed limits before you book.'], ['pet-friendly', 'dog-friendly']),
  item('pool', 'Pool', 'with a pool', 'A home with a pool has a pool for guests, indoors or outdoors, shared or private.', [['What to ask', 'Whether it is private and which months it is open']], ['Ask about safety rules and fencing.'], ['swimming-pool']),
  item('workspace', 'Workspace', 'with a workspace', 'A workspace means a desk and a chair set up for working during the stay.', [['What to ask', 'Desk, chair and internet speed']], ['Ask for the internet speed in writing if you need calls.'], ['desk', 'home-office']),
  item('ev-charger', 'EV charger', 'with an EV charger', 'An EV charger lets guests charge an electric car at the home.', [['What to ask', 'Plug type and who pays for power']], ['Match the plug type to your car before you book.'], ['electric-car-charging', 'ev-charging']),
  S('wifi', 'Fast wifi', 'with fast wifi', 'Fast wifi means an internet connection that suits video calls and streaming.', ['What to ask', 'The speed, in writing'], 'Run a speed test when you arrive.', ['high-speed-internet']),
  S('full-kitchen', 'Full kitchen', 'with a full kitchen', 'A full kitchen has a stove, an oven, a fridge and the pots and dishes to cook with.', ['What to ask', 'Which appliances and tools are there'], 'Ask whether basics such as oil and spices are supplied.', ['kitchen']),
  S('washer-dryer', 'Washer and dryer', 'with a washer and dryer', 'A washer and dryer in the home means laundry can be done during the stay without leaving.', ['What to ask', 'Whether it is in the home or shared'], 'Ask whether detergent is supplied.', ['laundry', 'in-suite-laundry']),
  S('hot-tub', 'Hot tub', 'with a hot tub', 'A hot tub is a heated tub for soaking, indoors or outdoors.', ['What to ask', 'Whether it is private and open all year'], 'Ask about the rules for using it at night.', ['spa']),
  S('fireplace', 'Fireplace', 'with a fireplace', 'A fireplace gives heat and a place to gather, wood-burning or gas.', ['What to ask', 'The fuel and who supplies it'], 'Ask whether wood is included.'),
  S('bbq', 'Barbecue', 'with a barbecue', 'A barbecue is a grill for cooking outdoors, on a patio, a deck or in the yard.', ['What to ask', 'The fuel and whether tools are supplied'], 'Ask where the grill sits and which rules apply.', ['bbq-grill', 'grill']),
  S('gym', 'Gym', 'with a gym', 'A gym means exercise equipment in the home or in the building.', ['What to ask', 'The hours and what equipment is there'], 'Ask whether a key fob or booking is needed.', ['fitness-room']),
  S('balcony', 'Balcony', 'with a balcony', 'A balcony is a small outdoor space attached to the home, above ground level.', ['What to ask', 'Its size and the view'], 'Ask about the building rules for using it.', ['terrace', 'patio']),
  S('air-conditioning', 'Air conditioning', 'with air conditioning', 'Air conditioning cools the home in summer, with a central system or room units.', ['What to ask', 'Central or room units'], 'Ask which rooms are cooled.', ['ac', 'central-air']),
  S('waterfront', 'Waterfront', 'on the waterfront', 'A waterfront home is next to a lake, river or bay.', ['What to ask', 'The dock, the beach and the water rules'], 'Ask about water safety rules for children.', ['lakefront', 'lake-view']),
  S('wheelchair-access', 'Wheelchair access', 'with wheelchair access', 'Wheelchair access means a step-free way in and enough room to move inside.', ['What to ask', 'Door widths, steps and the bathroom set-up'], 'Ask for photos of the entrance and the bathroom.', ['accessible', 'step-free']),
  S('private-entrance', 'Private entrance', 'with a private entrance', 'A private entrance means guests use their own door, not a shared hallway.', ['What to ask', 'How guests get in'], 'Ask whether the entrance is lit at night.'),
  S('games-room', 'Games room', 'with a games room', 'A games room is a space set up for play, such as a pool table, table tennis or video games.', ['What to ask', 'Which games are there'], 'Ask about the quiet hours.', ['game-room']),
  S('home-theatre', 'Home theatre', 'with a home theatre', 'A home theatre is a room with a large screen and sound for films and sport.', ['What to ask', 'The screen, the sound and the streaming accounts'], 'Ask whether you sign in to your own accounts.', ['movie-room'])
];
// How many bedrooms each kind of home can have, by what the kind is (its own words above). A page for a pair outside this does not
// exist: its address goes to the page of the home type. A studio counts as 0. Boook has small stays only: four bedrooms at most.
const BEDROOMS: Record<string, [number, number]> = {
  'tiny-home': [0, 2], 'guest-suite': [0, 2], 'executive-suite': [0, 3], loft: [0, 3], duplex: [1, 4], bungalow: [1, 4], townhouse: [1, 4], house: [1, 4], farmhouse: [1, 4], 'waterfront-home': [1, 4]
};
const stayExists = ([type, beds]: Item[]): boolean => {
  if (!beds || beds.slug === 'any-size') return true;
  const n = beds.slug === 'studio' ? 0 : Number.parseInt(beds.slug, 10); const [min, max] = BEDROOMS[type!.slug] ?? [0, 4];
  return n >= min && n <= max;
};
/** "Condos" reads "condo rentals", the words people search for. */
const rentals = (plural: string): string => `${plural.replace(/duplexes$/, 'duplex').replace(/s$/, '')} rentals`;
const STAYS: Family = {
  slug: 'stays', name: 'Stays', dims: [{ id: 'type', label: 'Property type', items: TYPES }, { id: 'beds', label: 'Bedrooms', items: BEDS }, { id: 'length', label: 'Stay length', items: LENGTHS }, { id: 'amenity', label: 'Amenity', items: AMENITIES }] as Dim[],
  phrase: (s) => [s[1]?.text, rentals(s[0]!.text), s[3]?.text, s[2]?.text].filter(Boolean).join(' '), short: fewer((s) => [s[1]?.text && few(s[1]), rentals(s[0]!.text)].filter(Boolean).join(' ')), valid: stayExists, cta: { label: 'See stays', href: '/book?type=stay' }
};

// ---- boats and jet skis ----
export const BOAT_TYPES: Item[] = [
  S('pontoon', 'Pontoon boats', 'pontoon boat rentals', 'A pontoon boat is a flat deck on two floats, steady on the water and roomy for a group.', ['Best for', 'Relaxed outings on a lake or bay'], 'Ask how many guests the deck is rated for.', ['pontoon-boat']),
  S('speedboat', 'Speedboats', 'speedboat rentals', 'A speedboat is a fast open boat with a strong engine, used for cruising and watersports.', ['Best for', 'Fast runs and watersports'], 'Ask about the licence you need to drive it.', ['motorboat']),
  S('sailboat', 'Sailboats', 'sailboat rentals', 'A sailboat is driven by the wind in its sails, with a small engine for the harbour.', ['Best for', 'Quiet days on the lake'], 'Ask whether a skipper comes with the boat.', ['sailing-yacht']),
  S('yacht', 'Yachts', 'yacht rentals', 'A yacht is a large, comfortable boat with cabins, a galley and deck space for guests.', ['Best for', 'Parties, events and long outings'], 'Ask about the crew and the maximum guests.', ['yachts', 'luxury-yacht']),
  S('fishing-boat', 'Fishing boats', 'fishing boat rentals', 'A fishing boat is set up with room to cast, rod holders and often a live well.', ['Best for', 'Fishing trips'], 'Ask about the fishing licence rules for the water you use.'),
  S('cabin-cruiser', 'Cabin cruisers', 'cabin cruiser rentals', 'A cabin cruiser is a motor boat with a covered cabin that can sleep guests.', ['Best for', 'Overnight trips'], 'Ask where the boat can dock for the night.'),
  S('party-boat', 'Party boats', 'party boat rentals', 'A party boat is a large boat with open deck space, set up for groups and music.', ['Best for', 'Birthdays, bachelor parties and events'], 'Ask about the sound rules on the water.', ['party-cruise']),
  S('bowrider', 'Bowriders', 'bowrider rentals', 'A bowrider is an open motor boat with seating in the front, popular for day outings.', ['Best for', 'Day outings with family and friends'], 'Ask how many life jackets come with it.'),
  S('catamaran', 'Catamarans', 'catamaran rentals', 'A catamaran is a boat with two hulls, wide and steady, with room for a group.', ['Best for', 'Groups who want a steady ride'], 'Ask whether the trip is sail or motor.'),
  S('houseboat', 'Houseboats', 'houseboat rentals', 'A houseboat is a boat built as a floating home with beds, a kitchen and a deck.', ['Best for', 'Stays on the water'], 'Ask about the route and the docking rules.'),
  S('kayak', 'Kayaks', 'kayak rentals', 'A kayak is a small, narrow boat paddled by one or two people.', ['Best for', 'Paddling along the shore'], 'Ask whether paddles and life jackets are included.', ['kayaks']),
  S('canoe', 'Canoes', 'canoe rentals', 'A canoe is an open boat paddled by one to three people.', ['Best for', 'Calm water and slow trips'], 'Ask about the weight limit.', ['canoes']),
  S('paddleboard', 'Paddleboards', 'paddleboard rentals', 'A paddleboard is a long board you stand or kneel on while you paddle.', ['Best for', 'Calm days on flat water'], 'Ask whether a leash and a life jacket are included.', ['sup', 'stand-up-paddleboard']),
  S('jet-ski', 'Jet skis', 'jet ski rentals', 'A jet ski is a small personal watercraft you ride like a scooter on the water.', ['Best for', 'Fast, active rides'], 'Ask about the licence and the age rules for riders.', ['jet-skis', 'wave-runner', 'personal-watercraft']),
  S('wake-boat', 'Wake boats', 'wake boat rentals', 'A wake boat is built to make a large wave behind it for wakeboarding and wake surfing.', ['Best for', 'Wakeboarding and surfing behind the boat'], 'Ask whether a ballast system and ropes are included.')
];
const BOAT_SIZE: Item[] = [any('any-group', 'Any group size'), S('up-to-6', 'Up to 6 guests', 'for up to 6 guests', 'A boat for up to six guests suits a couple, a family or a few friends.', ['Guests', 'Up to 6'], 'Count children as guests when you choose.'), S('7-to-12', '7 to 12 guests', 'for 7 to 12 guests', 'A boat for seven to twelve guests suits a larger family or a group of friends.', ['Guests', '7 to 12'], 'Check the seating, not only the rated number.'), S('13-to-25', '13 to 25 guests', 'for 13 to 25 guests', 'A boat for thirteen to twenty-five guests suits a party or a team outing.', ['Guests', '13 to 25'], 'Ask whether a crew member is required at this size.'), S('26-plus', '26 or more guests', 'for 26 or more guests', 'A boat for twenty-six or more guests is a large vessel, used for events and big gatherings.', ['Guests', '26 or more'], 'Ask about the rules for events on board.')];
const BOAT_TRIP: Item[] = [any('any-trip', 'Any trip length'), S('hourly', 'By the hour', 'by the hour', 'An hourly rental is booked one hour at a time, with a minimum set by the owner.', ['Booked by', 'The hour'], 'Ask about the minimum hours.'), S('half-day', 'Half day', 'for half-day trips', 'A half-day trip runs for about four hours.', ['Booked by', 'The half day'], 'Ask about the start times.'), S('full-day', 'Full day', 'for full-day trips', 'A full-day trip runs for about eight hours.', ['Booked by', 'The day'], 'Ask about fuel and what it costs on top.'), S('overnight', 'Overnight', 'for overnight trips', 'An overnight trip keeps the boat for a night or more, with a place to sleep on board.', ['Booked by', 'The night'], 'Ask where you may anchor or dock.'), S('weekly', 'By the week', 'by the week', 'A weekly rental keeps the boat for seven days.', ['Booked by', 'The week'], 'Ask about the return day and time.')];
const BOAT_FEATURE: Item[] = [any('any-feature', 'Any extra'), S('with-captain', 'With a captain', 'with a captain', 'A captain drives the boat, so guests do not need a licence or experience.', ['What to ask', 'The captain\'s licence and the hours covered'], 'Ask whether the captain\'s time is part of the rate.', ['captained', 'with-skipper']), S('fishing-gear', 'Fishing gear', 'with fishing gear', 'Fishing gear means rods, reels and tackle come with the boat.', ['What to ask', 'The rods, bait and tackle supplied'], 'Ask about the fishing licence rules.'), S('sound-system', 'Sound system', 'with a sound system', 'A sound system means speakers on board that play from your phone.', ['What to ask', 'How to connect a phone'], 'Ask about the sound rules on the water.', ['music']), S('swim-platform', 'Swim platform', 'with a swim platform', 'A swim platform is a flat step at the back of the boat for getting in and out of the water.', ['What to ask', 'The ladder and the depth rules'], 'Ask where swimming is allowed.'), S('galley', 'Galley kitchen', 'with a galley kitchen', 'A galley is a small kitchen on board with a sink, a fridge and a stove.', ['What to ask', 'The appliances on board'], 'Ask whether dishes are supplied.', ['kitchen']), S('boat-bbq', 'Barbecue on board', 'with a barbecue on board', 'A barbecue on board is a grill fixed to the boat for cooking on the water.', ['What to ask', 'The fuel and the safety rules'], 'Ask where the grill may be used.'), S('water-toys', 'Water toys', 'with water toys', 'Water toys are items such as floats, tubes and boards used behind or beside the boat.', ['What to ask', 'Which toys come with it'], 'Ask about the age and weight rules for each.', ['tubes', 'floats']), S('catering', 'Catering', 'with catering', 'Catering means food and drinks are arranged for the trip.', ['What to ask', 'The menu and the lead time'], 'Ask about dietary needs when you book.'), S('decorations', 'Decorations', 'with decorations', 'Decorations means the boat is dressed for the occasion, with balloons, banners or flowers.', ['What to ask', 'What the set-up covers'], 'Ask how early the crew can set up.'), S('life-jackets', 'Life jackets included', 'with life jackets included', 'Life jackets included means the boat carries one for every guest, in the sizes you need.', ['What to ask', 'Child and adult sizes'], 'Tell the owner how many children are coming.')];
// One kayak, canoe, paddleboard or jet ski carries one to three people: no page for 12 guests, a captain or a galley on one.
const SMALL_CRAFT = ['kayak', 'canoe', 'paddleboard', 'jet-ski'];
const SMALL_CRAFT_EXTRAS = ['any-feature', 'fishing-gear', 'life-jackets'];
const boatExists = ([type, size, , extra]: Item[]): boolean => !SMALL_CRAFT.includes(type!.slug) || ((!size || ['any-group', 'up-to-6'].includes(size.slug)) && (!extra || SMALL_CRAFT_EXTRAS.includes(extra.slug)));
const LICENCE = { href: '/guides/boat-and-jet-ski-licence-ontario', label: 'Licence and age rules for boats and jet skis' };
const BOATS: Family = {
  slug: 'boats', name: 'Boats and jet skis', dims: [{ id: 'type', label: 'Boat type', items: BOAT_TYPES }, { id: 'size', label: 'Group size', items: BOAT_SIZE }, { id: 'trip', label: 'Trip length', items: BOAT_TRIP }, { id: 'feature', label: 'Extra', items: BOAT_FEATURE }] as Dim[],
  phrase: (s) => [s[0]!.text, s[1]?.text, s[3]?.text, s[2]?.text].filter(Boolean).join(' '), short: fewer((s) => s[0]!.text), valid: boatExists, cta: { label: 'See boats', href: '/book?type=boat' }, related: [{ title: 'Before you go', links: [LICENCE] }]
};

// ---- cars ----
export const CAR_CLASSES: Item[] = [
  S('economy', 'Economy cars', 'economy car rentals', 'An economy car is a small, fuel-efficient car for getting around the city.', ['Best for', 'City driving and short trips'], 'Check the boot space against your luggage.', ['compact', 'compact-car']),
  S('sedan', 'Sedans', 'sedan rentals', 'A sedan is a four-door car with a separate boot, comfortable for a few passengers.', ['Seats', 'Four to five'], 'Check the boot space for bags.', ['sedans']),
  S('suv', 'SUVs', 'SUV rentals', 'An SUV is a tall car with more room inside and, on many models, all-wheel drive.', ['Seats', 'Five to seven'], 'Ask whether it has all-wheel drive.', ['suvs', 'crossover']),
  S('minivan', 'Minivans', 'minivan rentals', 'A minivan is a family vehicle with sliding doors and seats for seven or more.', ['Seats', 'Seven or more'], 'Ask how many seats fold flat.', ['family-van']),
  S('pickup', 'Pickup trucks', 'pickup truck rentals', 'A pickup truck has an open bed behind the cab for carrying loads.', ['Best for', 'Moving and hauling'], 'Ask about the bed size and the load limit.', ['truck', 'pickup-truck']),
  S('cargo-van', 'Cargo vans', 'cargo van rentals', 'A cargo van is a van with a large enclosed space for moving and deliveries.', ['Best for', 'Moving and deliveries'], 'Ask about the cargo height and the licence you need.', ['moving-van']),
  S('passenger-van', 'Passenger vans', 'passenger van rentals', 'A passenger van seats ten to fifteen people, for groups and teams.', ['Seats', 'Ten to fifteen'], 'Ask about the licence rules for a large van.', ['15-passenger-van']),
  S('luxury', 'Luxury cars', 'luxury car rentals', 'A luxury car is a high-end car with a premium interior and strong performance.', ['Best for', 'Events, business and special days'], 'Ask about the deposit for a premium car.', ['luxury-car']),
  S('sports-car', 'Sports cars', 'sports car rentals', 'A sports car is a low, fast car built for driving enjoyment.', ['Best for', 'Special days and weekend drives'], 'Ask about the age rules for drivers.', ['sports-cars']),
  S('convertible', 'Convertibles', 'convertible rentals', 'A convertible is a car with a roof that folds away for open-air driving.', ['Best for', 'Summer drives'], 'Ask how the roof works and about the boot space with it down.'),
  S('electric', 'Electric cars', 'electric car rentals', 'An electric car runs on a battery and is charged at a plug.', ['Best for', 'Quiet city driving with no fuel stops'], 'Ask about the range and the charger plug type.', ['ev', 'electric-vehicle']),
  S('hybrid', 'Hybrid cars', 'hybrid car rentals', 'A hybrid car uses a petrol engine and an electric motor together to use less fuel.', ['Best for', 'Long drives with fewer fuel stops'], 'Ask about the fuel economy.', ['hybrids']),
  S('limousine', 'Limousines', 'limousine rentals', 'A limousine is a long, comfortable car for passengers, usually driven by a chauffeur.', ['Best for', 'Weddings, proms and nights out'], 'Ask how many passengers it seats.', ['stretch-limo']),
  S('exotic', 'Exotic cars', 'exotic car rentals', 'An exotic car is a rare, high-performance car, rented for a day or a weekend.', ['Best for', 'Photos, events and a special day'], 'Ask about the mileage limit and the insurance rules.', ['supercar'])
];
const CAR_LENGTH: Item[] = [any('any-length', 'Any rental length'), S('hourly', 'By the hour', 'by the hour', 'An hourly rental is booked a few hours at a time.', ['Booked by', 'The hour'], 'Ask about the minimum hours.'), S('daily', 'By the day', 'by the day', 'A daily rental is booked one day at a time.', ['Booked by', 'The day'], 'Ask about the daily kilometre limit.', ['day-rental']), S('weekend', 'Weekend', 'for the weekend', 'A weekend rental runs from Friday to Monday.', ['Booked by', 'The weekend'], 'Ask about the pick-up and return times.'), S('weekly', 'By the week', 'by the week', 'A weekly rental keeps the car for seven days.', ['Booked by', 'The week'], 'Ask whether the kilometres are unlimited.'), S('monthly', 'By the month', 'by the month', 'A monthly rental keeps the car for thirty days or more.', ['Booked by', 'The month'], 'Ask about the monthly kilometre allowance.', ['long-term'])];
const CAR_FEATURE: Item[] = [any('any-feature', 'Any extra'), S('unlimited-km', 'Unlimited kilometres', 'with unlimited kilometres', 'Unlimited kilometres means the rental has no daily distance limit.', ['What to ask', 'Whether it applies to the whole trip'], 'Check the limit if you plan a long drive.', ['unlimited-mileage']), S('delivery', 'Delivery', 'with delivery', 'Delivery means the car is brought to your address or to a meeting point.', ['What to ask', 'Where it delivers and the fee'], 'Ask for the delivery window.'), S('airport-pickup', 'Airport pick-up', 'with airport pick-up', 'Airport pick-up means the car is ready for you when you land.', ['What to ask', 'Which airport and which terminal'], 'Give your flight number when you book.'), S('child-seat', 'Child seat', 'with a child seat', 'A child seat is a safety seat for a young passenger, fitted to the car.', ['What to ask', 'The ages and weights it covers'], 'Ask whether it is fitted for you.'), S('winter-tires', 'Winter tires', 'with winter tires', 'Winter tires grip better in snow and cold, and suit Ontario roads from late autumn.', ['What to ask', 'Whether the tires are fitted'], 'Ask for them before a winter trip.', ['snow-tires']), S('gps', 'GPS', 'with GPS', 'GPS means the car has a navigation screen or a unit to guide you.', ['What to ask', 'Built in or a separate unit'], 'Ask whether your phone connects to the screen.', ['navigation']), S('roof-rack', 'Roof rack', 'with a roof rack', 'A roof rack carries extra bags, skis or bikes on top of the car.', ['What to ask', 'The load limit and fittings'], 'Bring your own straps if you can.'), S('no-deposit', 'Low deposit', 'with a low deposit', 'A low deposit means a smaller amount is held while the car is out.', ['What to ask', 'The amount and when it is returned'], 'Ask when the hold is released.'), S('second-driver', 'Second driver', 'with a second driver', 'A second driver is another person who is allowed to drive the rental.', ['What to ask', 'The fee and the licence checks'], 'Add the person before pick-up.', ['additional-driver'])];
const CARS: Family = {
  slug: 'cars', name: 'Cars', dims: [{ id: 'class', label: 'Car type', items: CAR_CLASSES }, { id: 'length', label: 'Rental length', items: CAR_LENGTH }, { id: 'feature', label: 'Extra', items: CAR_FEATURE }] as Dim[],
  phrase: (s) => [s[0]!.text, s[2]?.text, s[1]?.text].filter(Boolean).join(' '), short: fewer((s) => s[0]!.text), cta: { label: 'See cars', href: '/book?type=car' }
};
const M = (slug: string, make: string, model: string, body: string): Item => item(slug, `${make} ${model}`, `${make} ${model} rentals`, `The ${make} ${model} is ${/^[aeiou]/i.test(body) ? 'an' : 'a'} ${body}.`, [['Make', make], ['Body style', body]], ['Ask which model year the rental is.']);
export const CAR_MODELS: Item[] = [
  M('toyota-corolla', 'Toyota', 'Corolla', 'compact sedan'), M('toyota-camry', 'Toyota', 'Camry', 'mid-size sedan'), M('toyota-rav4', 'Toyota', 'RAV4', 'compact SUV'), M('toyota-sienna', 'Toyota', 'Sienna', 'minivan'),
  M('honda-civic', 'Honda', 'Civic', 'compact car'), M('honda-accord', 'Honda', 'Accord', 'mid-size sedan'), M('honda-cr-v', 'Honda', 'CR-V', 'compact SUV'), M('honda-odyssey', 'Honda', 'Odyssey', 'minivan'),
  M('hyundai-elantra', 'Hyundai', 'Elantra', 'compact sedan'), M('hyundai-tucson', 'Hyundai', 'Tucson', 'compact SUV'), M('hyundai-santa-fe', 'Hyundai', 'Santa Fe', 'mid-size SUV'), M('kia-forte', 'Kia', 'Forte', 'compact sedan'),
  M('kia-sportage', 'Kia', 'Sportage', 'compact SUV'), M('kia-carnival', 'Kia', 'Carnival', 'minivan'), M('nissan-rogue', 'Nissan', 'Rogue', 'compact SUV'), M('nissan-altima', 'Nissan', 'Altima', 'mid-size sedan'),
  M('mazda-3', 'Mazda', 'Mazda3', 'compact car'), M('mazda-cx-5', 'Mazda', 'CX-5', 'compact SUV'), M('ford-escape', 'Ford', 'Escape', 'compact SUV'), M('ford-f-150', 'Ford', 'F-150', 'pickup truck'),
  M('ford-transit', 'Ford', 'Transit', 'van'), M('ford-mustang', 'Ford', 'Mustang', 'sports car'), M('chevrolet-malibu', 'Chevrolet', 'Malibu', 'mid-size sedan'), M('chevrolet-equinox', 'Chevrolet', 'Equinox', 'compact SUV'),
  M('chevrolet-silverado', 'Chevrolet', 'Silverado', 'pickup truck'), M('chevrolet-suburban', 'Chevrolet', 'Suburban', 'full-size SUV'), M('gmc-yukon', 'GMC', 'Yukon', 'full-size SUV'), M('jeep-wrangler', 'Jeep', 'Wrangler', 'off-road SUV'),
  M('jeep-grand-cherokee', 'Jeep', 'Grand Cherokee', 'mid-size SUV'), M('volkswagen-jetta', 'Volkswagen', 'Jetta', 'compact sedan'), M('volkswagen-tiguan', 'Volkswagen', 'Tiguan', 'compact SUV'), M('subaru-outback', 'Subaru', 'Outback', 'wagon-style SUV'),
  M('subaru-forester', 'Subaru', 'Forester', 'compact SUV'), M('tesla-model-3', 'Tesla', 'Model 3', 'electric sedan'), M('tesla-model-y', 'Tesla', 'Model Y', 'electric SUV'), M('tesla-model-s', 'Tesla', 'Model S', 'electric sedan'),
  M('bmw-3-series', 'BMW', '3 Series', 'luxury sedan'), M('bmw-x5', 'BMW', 'X5', 'luxury SUV'), M('mercedes-c-class', 'Mercedes-Benz', 'C-Class', 'luxury sedan'), M('mercedes-gle', 'Mercedes-Benz', 'GLE', 'luxury SUV'),
  M('audi-a4', 'Audi', 'A4', 'luxury sedan'), M('audi-q5', 'Audi', 'Q5', 'luxury SUV'), M('lexus-rx', 'Lexus', 'RX', 'luxury SUV'), M('cadillac-escalade', 'Cadillac', 'Escalade', 'full-size luxury SUV'),
  M('dodge-grand-caravan', 'Dodge', 'Grand Caravan', 'minivan'), M('chrysler-pacifica', 'Chrysler', 'Pacifica', 'minivan'), M('porsche-911', 'Porsche', '911', 'sports car'), M('mercedes-sprinter', 'Mercedes-Benz', 'Sprinter', 'large van')
];
const MODELS: Family = {
  slug: 'car-models', name: 'Car models', dims: [{ id: 'model', label: 'Make and model', items: CAR_MODELS }, { id: 'length', label: 'Rental length', items: CAR_LENGTH }, { id: 'feature', label: 'Extra', items: CAR_FEATURE }] as Dim[],
  phrase: (s) => [s[0]!.text, s[2]?.text, s[1]?.text].filter(Boolean).join(' '), short: fewer((s) => s[0]!.text), cta: { label: 'See cars', href: '/book?type=car' }
};

// ---- chauffeur service ----
const CH_SERVICE: Item[] = [
  S('airport-transfer', 'Airport transfers', 'airport transfers with a chauffeur', 'An airport transfer is a ride between the airport and your address, with the driver tracking your flight.', ['Best for', 'Arrivals and departures'], 'Give your flight number when you book.', ['airport-pickup', 'airport-ride']),
  S('hourly-chauffeur', 'Chauffeur by the hour', 'chauffeur service by the hour', 'A chauffeur by the hour stays with you and the car for a set number of hours, for meetings, shopping or a night out.', ['Booked by', 'The hour'], 'Ask about the minimum hours.', ['as-directed']),
  S('point-to-point', 'Point to point rides', 'point-to-point chauffeur rides', 'A point-to-point ride goes from one address to another for a fixed fare.', ['Booked by', 'The trip'], 'Ask what waiting time is included.'),
  S('wedding-car', 'Wedding cars', 'wedding chauffeur service', 'A wedding chauffeur drives the couple or the wedding party in a decorated car on the day.', ['Best for', 'Weddings'], 'Agree on the route and the photo stops ahead of time.'),
  S('corporate-travel', 'Corporate travel', 'corporate chauffeur service', 'Corporate chauffeur service drives staff and guests to meetings and events, billed to the company.', ['Best for', 'Business travel'], 'Ask for one invoice for all rides.', ['business-travel']),
  S('night-out', 'Night out', 'chauffeur service for a night out', 'A night-out chauffeur drives you between venues and home at the end of the evening.', ['Best for', 'Evenings out'], 'Share the list of stops so the driver can plan the route.'),
  S('city-tour', 'City tours', 'chauffeur-driven city tours', 'A city tour is a drive past the sights with a driver who knows the area.', ['Best for', 'Visitors'], 'Tell the driver what you want to see first.', ['sightseeing']),
  S('event-shuttle', 'Event shuttles', 'event shuttle service', 'An event shuttle moves a group between a hotel and a venue on a set schedule.', ['Best for', 'Weddings, conferences and games'], 'Share the event times so the schedule fits.')
];
const CH_VEHICLE: Item[] = [any('any-vehicle', 'Any vehicle'), S('sedan', 'Sedan', 'in a sedan', 'A sedan seats up to three passengers and a few bags.', ['Seats', 'Up to three'], 'Count your bags as well as your passengers.'), S('luxury-sedan', 'Luxury sedan', 'in a luxury sedan', 'A luxury sedan is a premium car with a quiet cabin for up to three passengers.', ['Seats', 'Up to three'], 'Ask for the exact model.'), S('suv', 'SUV', 'in an SUV', 'An SUV seats up to six passengers with room for luggage.', ['Seats', 'Up to six'], 'Ask about the luggage space with all seats in use.'), S('stretch-limo', 'Stretch limousine', 'in a stretch limousine', 'A stretch limousine is a long car with a lounge seating area for a group.', ['Seats', 'Six to ten'], 'Ask about the rules for drinks on board.', ['limousine', 'limo']), S('sprinter-van', 'Sprinter van', 'in a sprinter van', 'A sprinter van is a large van with comfortable seats for a group and their bags.', ['Seats', 'Ten to fourteen'], 'Ask about the height for any equipment.'), S('party-bus', 'Party bus', 'in a party bus', 'A party bus is a large vehicle with lounge seating and a sound system for groups.', ['Seats', 'Fifteen or more'], 'Ask about the sound and stop rules.')];
const CH_TIME: Item[] = [any('any-time', 'Any booking length'), S('one-way', 'One way', 'for a one-way ride', 'A one-way ride takes you from the pick-up to a single drop-off.', ['Booked by', 'The ride'], 'Check the wait time included at pick-up.'), S('return-trip', 'Return trip', 'for a return trip', 'A return trip takes you out and brings you back on the same booking.', ['Booked by', 'The round trip'], 'Say when you want to be collected.', ['round-trip']), S('half-day', 'Half day', 'for a half day', 'A half-day booking keeps the car and driver for about four hours.', ['Booked by', 'The half day'], 'Agree on the stops ahead of time.'), S('full-day', 'Full day', 'for a full day', 'A full-day booking keeps the car and driver for about eight hours.', ['Booked by', 'The day'], 'Ask about the driver\'s meal break.')];
const CH_FEATURE: Item[] = [any('any-extra', 'Any extra'), S('meet-and-greet', 'Meet and greet', 'with a meet and greet', 'A meet and greet means the driver waits for you with a sign at arrivals.', ['What to ask', 'Where the driver waits'], 'Share your phone number with the driver.'), S('child-seat', 'Child seat', 'with a child seat', 'A child seat is fitted in the car before the ride.', ['What to ask', 'The ages and weights it covers'], 'Tell us the age of each child.'), S('refreshments', 'Refreshments', 'with refreshments', 'Refreshments means water and drinks are waiting in the car.', ['What to ask', 'What is stocked'], 'Share any dietary needs.'), S('extra-stops', 'Extra stops', 'with extra stops', 'Extra stops means the driver can pause at more than one place on the route.', ['What to ask', 'How many stops and how long each'], 'Send the list of stops ahead of time.'), S('wheelchair-van', 'Wheelchair access', 'with wheelchair access', 'Wheelchair access means a vehicle with a ramp or lift and space for the chair.', ['What to ask', 'The chair size it fits'], 'Book early, as these vehicles are few.', ['accessible'])];
const CHAUFFEUR: Family = {
  slug: 'chauffeur', name: 'Chauffeur service', dims: [{ id: 'service', label: 'Service', items: CH_SERVICE }, { id: 'vehicle', label: 'Vehicle', items: CH_VEHICLE }, { id: 'time', label: 'Booking length', items: CH_TIME }, { id: 'feature', label: 'Extra', items: CH_FEATURE }] as Dim[],
  phrase: (s) => [s[0]!.text, s[1]?.text, s[3]?.text, s[2]?.text].filter(Boolean).join(' '), short: fewer((s) => few(s[0]!)), cta: { label: 'See chauffeurs', href: '/book?type=chauffeur' }
};

// ---- the supply side: owners who list a property, a boat or a car (REQ-082, shown openly beside the guest side) ----
const hostAsset = (it: Item, who: string, text: string, tip: string): Item => item(it.slug, who, text, it.blurb, [['Who lists it', 'Owners and operators']], [tip]);
const OWNER = (it: Item) => `${it.text.replace(/ rentals$/, '').replace(/s$/, '')} owners`;
export const HOST_ASSETS: Item[] = [
  ...TYPES.map((t) => hostAsset(t, `${t.name.replace(/(?<=x)es$|s$/, '')} owners`, OWNER(t), 'Write down the house rules before the first guest arrives.')),
  ...BOAT_TYPES.map((t) => hostAsset(t, `${t.name.replace(/(?<=x)es$|s$/, '')} owners`, OWNER(t), 'Keep the safety equipment list current and show it in the listing.')),
  ...CAR_CLASSES.map((t) => hostAsset(t, `${t.name.replace(/(?<=x)es$|s$/, '')} owners`, OWNER(t), 'Keep the service and insurance papers ready to show.'))
];
export const HOST_ANGLES: Item[] = [
  S('earnings', 'Earnings', 'earnings', 'Earnings come from the rate, the days booked and the costs the owner carries, such as cleaning, fees and upkeep.', ['What decides it', 'The rate, the days booked and the costs'], 'Ask for a statement that shows every deduction.', ['income']),
  S('how-to-list', 'How to list', 'how to list', 'Listing means photographs, a plain description, the rules and the calendar, put in front of guests.', ['What you need', 'Photos, a description, rules and a calendar'], 'Start with clear photos in daylight.', ['listing']),
  S('rules', 'Rules and licences', 'rules and licences', 'Rules and licences are the local bylaws, permits and building rules that apply to renting this out.', ['Where to check', 'The city and the building'], 'Read the city page on short-term rules before you list.', ['licences', 'bylaws']),
  S('insurance', 'Insurance', 'insurance', 'Insurance for hosting means cover that names the rental use, not only the ordinary owner policy.', ['What to ask', 'Whether the policy covers paying guests'], 'Ask your insurer in writing.', ['cover']),
  S('pricing', 'Pricing', 'pricing', 'Pricing means a rate that follows the season, the day of the week and local events, inside limits the owner sets.', ['Who sets it', 'The owner sets the limits'], 'Set a lowest rate you will accept.', ['rates'])
];
const HOST: Family = {
  slug: 'host', name: 'List with us', dims: [{ id: 'asset', label: 'What you own', items: HOST_ASSETS }, { id: 'angle', label: 'Topic', items: HOST_ANGLES }] as Dim[],
  phrase: (s) => `${s[1] ? `${s[1].text} for ` : ''}${s[0]!.text}`, short: (s) => [`${s[0]!.text}${s[1] ? `: ${s[1].text}` : ''}`, `${s[0]!.text.replace(/ owners$/, '')}${s[1] ? `: ${s[1].text}` : ' owners'}`], noOccasions: true, related: [{ title: 'For guests', links: [{ href: '/stays', label: 'Stays to book' }, { href: '/boats', label: 'Boats and jet skis to rent' }, { href: '/cars', label: 'Cars to rent' }, { href: '/chauffeur', label: 'Chauffeur service' }] },
    { title: 'Rules to read first', links: [{ href: '/guides/toronto-short-term-rental-rules', label: 'Toronto short-term rental rules' }, LICENCE] }],
  scope: (p) => p.country === 'CA' || p.feature === 'region' || p.feature === 'country', cta: { label: 'Post your listing for free', href: '/post-a-listing' }
};

// ---- occasions: every family is multiplied by these ----
const UC = (slug: string, name: string, audience: string, blurb: string, tips: string[]): UseCase => ({ slug, name, audience, brief: BRIEF[slug]![0], tag: BRIEF[slug]![1], blurb, tips });
const BRIEF: Record<string, [string, string]> = { corporate: ['work trips', 'work'], relocation: ['a move', 'move'], 'insurance-stay': ['insurance stays', 'insurance'], family: ['families', 'family'], 'film-crew': ['film crews', 'film'], renovation: ['a renovation', 'reno'] };
export const USE_CASES: UseCase[] = [
  UC('corporate', 'Corporate', 'corporate stays', 'Companies book for staff on assignment who need a comfortable base and a place to work.', ['Ask for an invoice that names the company.', 'Choose a base near the office or the transit line.']),
  UC('relocation', 'Relocation', 'people relocating', 'People moving to a new city need a place or a ride for a month or more while they settle.', ['Book a month, then extend if the search takes longer.', 'Ask about utilities and internet.']),
  UC('insurance-stay', 'Insurance stay', 'insurance stays', 'After a loss at home, an insurer may cover a temporary home or a car while repairs are done.', ['Ask your adjuster what the policy covers before you choose.', 'Keep the invoice and the dates for your claim.']),
  UC('family', 'Family', 'families', 'Families look for room for everyone, a kitchen and space for children to play.', ['Count beds and seats, not only rooms.', 'Ask about stairs, fences and a quiet street.']),
  UC('film-crew', 'Film crew', 'film crews', 'Crews on a shoot need beds for several people, parking for vehicles and a place to store gear.', ['Ask about parking for vans and about noise rules.', 'Agree on the dates early, as shoots move.']),
  UC('renovation', 'Renovation', 'households displaced by renovation', 'Households leave their home while a renovation is done and need a comfortable place for the weeks it takes.', ['Plan for a few extra weeks in case the work runs long.', 'Ask whether you can extend without moving.'])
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
  { slug: 'property-types', name: 'Property types', subject: 'property type', items: TYPES },
  { slug: 'boat-types', name: 'Boat types', subject: 'boat type', items: BOAT_TYPES },
  { slug: 'car-types', name: 'Car types', subject: 'car type', items: CAR_CLASSES },
  { slug: 'car-models', name: 'Car models', subject: 'car model', items: CAR_MODELS }
];

export const GTA = new Set(['toronto', 'brampton', 'mississauga', 'caledon', 'ajax', 'pickering', 'oshawa', 'whitby', 'clarington', 'scugog', 'uxbridge', 'brock', 'burlington', 'halton hills', 'milton', 'oakville', 'aurora', 'east gwillimbury', 'georgina', 'king', 'markham', 'newmarket', 'richmond hill', 'vaughan', 'whitchurch-stouffville', 'stouffville']);
const ON = '08';
export const serve = (p: Place): { served: boolean; line: string } => {
  const served = p.country === 'CA' && p.admin1 === ON && p.feature === 'city' && GTA.has(p.name.toLowerCase());
  if (served) return { served, line: `BOOOK works across Toronto and the Greater Toronto Area, which includes ${p.name}. See the stays that are open now on the book page.` };
  return { served, line: `BOOOK works across Toronto and the Greater Toronto Area today. ${p.name} is coming soon for our own team, and a stay request for ${p.name} is read by a person. Local businesses across Canada are on the local businesses pages.` };
};
export const BOOOK: Brand = { name: 'BOOOK', families: [STAYS, BOATS, CARS, MODELS, CHAUFFEUR, HOST], useCases: USE_CASES, compare: COMPARE, serve, about: 'BOOOK is for cars, boats, jet skis, small stays and chauffeurs, with our own small stays in Toronto and the GTA and local businesses across Canada.', cta: { label: 'See everything you can book', href: '/book' } };
