// A labelled example picture for a local business with none of its own (REQ-129). Its own upload and its own website come first.
// The files stand in public/examples, 960 px wide, from Wikimedia Commons. One business always gets the same one.
export const EXAMPLE = 'Example picture';
/** File name: who made it, its licence, its page on Wikimedia Commons. Number plates are blurred. */
const FROM: Record<string, readonly [by: string, licence: string, file: string]> = {
  'cottage-1': ['RichardBH', 'CC BY 2.0', 'Cottage_2012_(9215653988).jpg'],
  'cottage-2': ['Jennifer Aitkens', 'CC BY 2.0', 'Green_shutters_(238474420).jpg'],
  'cottage-3': ['sookie', 'CC BY 2.0', 'Muskoka_modernist_(1955)_-_Flickr_-_416style.jpg'],
  'cottage-4': ['RichardBH', 'CC BY 2.0', 'Cottage_2012_(9212877895).jpg'],
  'cabin-2': ['vastateparksstaff', 'CC BY 2.0', 'Cabin_14_living_room_sofa_fireplace_microwave_Douthat_State_Park_Virginia_(27698134543).jpg'],
  'cabin-4': ['Yunxi Shi', 'CC0', 'Winter_cabin_in_California_(Unsplash_LPS_zk5MsqA).jpg'],
  'room-1': ['Mx. Granger', 'CC0', 'Bed_at_Tianhe_Hotel_in_Shenzhen.jpg'],
  'room-2': ['Kurt Kaiser', 'CC0', 'Bed_in_hotel_room_2.jpg'],
  'room-3': ['Kurt Kaiser', 'CC0', 'Bed_in_hotel_room_3.jpg'],
  'room-4': ['Kurt Kaiser', 'CC0', 'Bed_in_hotel_room_5.jpg'],
  'room-5': ['Tony Webster', 'CC BY 2.0', 'Staybridge_Suites_Hotel_Room_Bed_-_Eau_Claire,_Wisconsin_(48651011701).jpg'],
  'room-6': ['Tangopaso', 'Public domain', 'Room_Hotel_Sofitel_Strasbourg.jpg'],
  'hostel-1': ['Andreas Praefcke', 'Public domain', 'Ravensburg_Veitsburg_Jugendherberge_2012_06.jpg'],
  'hostel-3': ['Barnacles Budget Accommodation', 'CC BY 2.0', 'Qsh_dorm_bunk_beds_(10943035686).jpg'],
  'boat-1': ['Guilhem Vellut', 'CC BY 2.0', 'Motorboat_@_Sentier_des_Roselières_@_Lake_Annecy_@_Saint-Jorioz_(50478886927).jpg'],
  'boat-4': ['Purple Slog', 'CC BY 2.0', 'Motorboat_on_Lake_Michigan_in_Milwaukee,_Wisconsin_on_September_2,_2006_(237440553).jpg'],
  'charter-1': ['smudger888', 'CC BY 2.0', 'Small_sport_fishing_boat.jpg'],
  'charter-2': ['NotFromSerbia', 'CC0', 'Sailboat_on_Wabamun_Lake.jpg'],
  'tour-1': ['Ron Cogswell', 'CC BY 2.0', 'Tour_Boats_--_Spirit_Island_Maligne_Lake_Alberta_(CA)_(49124780677).jpg'],
  'marina-2': ['National Park Service', 'Public domain', 'Boats_Docked_at_Fort_Washington_Marina_(fce12c9a-1dd8-b71b-0bd4-585cefe7b1c1).jpg'],
  'marina-3': ['Shixart1985', 'CC BY 2.0', 'Boats_docked_at_a_marina_with_mountains_in_the_background_on_a_sunny_day.jpg'],
  'jetski-1': ['Perituss', 'CC0', 'Moscow_Oblast_2026-06-12_57.jpg'],
  'jetski-2': ['Roqqy', 'CC BY 3.0', 'Vattenskoter.jpg'],
  'paddle-1': ['Phil Dolby', 'CC BY 2.0', 'Abereiddy_-_kayaks_at_beach.jpg'],
  'limo-1': ['Thomas R Machnitzki', 'CC BY 3.0', 'Stretch_limousine_Memphis_TN_Dec_2013_009.jpg'],
  'limo-2': ['Rutger van der Maar', 'CC BY 2.0', '2000_Lincoln_Town_Car_4.6_V8_stretch_limousine_(53198205839).jpg'],
  'car-2': ['OWS Photography', 'CC BY 4.0', 'Cadillac_Escalade_ESV_(GMTK2XX)_Washington_DC_Metro_Area,_USA_(1).jpg'],
  'car-3': ['Baron Maddock', 'CC BY 4.0', '2021_Cadillac_Escalade_rear.jpg'],
  'paddle-4': ['David Ratledge', 'CC BY 4.0', 'Red_Canoe_-_Big_Ridge_State_Park,_Tennessee_-_May_17,_2014.jpg'],
  'paddle-5': ['National Park Service, Diane Renkin', 'Public domain', 'Kayaks_beached_at_6A3_in_southeast_arm_of_Yellowstone_Lake_(2b74eb83-8bdb-4766-b326-3d347fce9c25).jpg']
};
const PICK: Record<string, readonly string[]> = {
  stay: ['room'], cottage: ['cottage'], vacation_rental: ['cottage', 'cabin'], cabin: ['cabin'], lodge: ['cabin'], hostel: ['hostel'],
  boat: ['boat', 'marina'], boat_charter: ['charter'], fishing_charter: ['charter'], boat_tour: ['tour'], paddle_rental: ['paddle'], marina: ['marina'], jet_ski: ['jetski'], chauffeur: ['car'], limousine: ['limo']
};
export interface Example { src: string; by: string; licence: string; page: string }
const make = (n: string): Example => { const [by, licence, file] = FROM[n]!; return { src: `/examples/${n}.webp`, by, licence, page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}` }; };
/** Every example, for the list of credits. */
export const EXAMPLES: readonly Example[] = Object.keys(FROM).map(make);
/** The example for a business: by its `style`, else by what it rents. A jet ski of a boat company is a jet ski. */
export function exampleOf(id: string, kind: string, style: string): Example {
  const groups = PICK[kind === 'jet_ski' ? kind : style] ?? PICK[kind] ?? PICK.stay!, set = Object.keys(FROM).filter((n) => groups.includes(n.replace(/-\d+$/, '')));
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return make(set[h % set.length]!);
}
export const exampleNote = (name: string): string => `An example, not a picture of ${name}. They have not added any yet.`;
export const exampleCredit = (e: Example): string => `Picture: ${e.by}, ${e.licence}, Wikimedia Commons`;
