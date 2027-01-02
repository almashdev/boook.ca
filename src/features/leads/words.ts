import { sourceWords } from '@almash/kit/leads';

// BOOOK's own names of its public forms, for the staff pages, the emails and the app (kit leads, REQ-123). `finish` false: never an
// email about it (a business fills it).
export const LEAD_FORMS: Record<string, { name: string; finish: boolean; at: string }> = {
  stay_request: { name: 'Stay request', finish: true, at: '/book' }, contact: { name: 'Contact form', finish: true, at: '/contact' },
  supply_request: { name: 'Request to a local business', finish: true, at: '/book' }, dates_open: { name: 'Date alert', finish: true, at: '/book' },
  owner_application: { name: 'Owner application', finish: true, at: '/list-your-property' }, partner_application: { name: 'Partner application', finish: true, at: '/partners' },
  game_claim: { name: 'Prize claim', finish: false, at: '/' }, supply_claim: { name: 'Business claim', finish: false, at: '/find' }, supply_join: { name: 'New listing', finish: false, at: '/list-your-property' }
};
export const LEAD_FORM_NAMES: Record<string, string> = { ...Object.fromEntries(Object.entries(LEAD_FORMS).map(([k, v]) => [k, v.name])), photo_box: 'Phone box on the photos', missed_call: 'Missed call', long_look: 'Long look at a page', concierge_partner: 'Concierge partner', partner_lead: 'Handed in by a partner' };
/** Where a lead came from. These sources say the same as their form, so the form is named once. */
export const leadFrom = (l: { source: string; form: string }): string => sourceWords(['contact_form', 'prize_game'].includes(l.source) ? { ...l, source: l.form } : l, LEAD_FORM_NAMES);
export interface PhoneBoxRules { photos: boolean; free: number; skip: boolean }
/** The setting as the kit's rules. The box on the calendar stays off: BOOOK shows every open day. */
export const boxRules = (r: PhoneBoxRules) => ({ photos: r.photos, dates: false, free: r.free, skip: r.skip });
/** What a form kept beside the lead, as lines a person reads: a stored time in the portal's own words, no internal ids. */
export const leadDetail = (detail: Record<string, unknown> | null | undefined, words: (s: string) => string, when: (iso: string) => string): Array<[string, string]> => Object.entries(detail ?? {})
  .filter(([k, v]) => ['string', 'number', 'boolean'].includes(typeof v) && !/(^|_)id$/.test(k))
  .map(([k, v]) => [words(k), typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:/.test(v) ? when(v) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v)]);
/** People who left only a phone number (0284): how many are in the four tries, and whether a step may be a text. */
export const phoneSteps = (p: { people: number; texts: boolean }): string => `${p.people} ${p.people === 1 ? 'person' : 'people'} who left only a phone number ${p.people === 1 ? 'is' : 'are'} in our four tries by phone. ${p.texts ? 'A step is a text while the shared line can send it, and a To do to call when it cannot.' : 'Each step is a To do to call: texts for it are off in Settings.'}`;
/** The state of booked calls (0283) in one sentence. */
export const bookedCalls = (d: { on: boolean; open: number }): string => (!d.on ? 'Booked calls are off: an Admin turns them on in Settings.' : d.open ? `${d.open} ${d.open === 1 ? 'time is' : 'times are'} open now. Owners and partners get the link after their form, and you can send it from a lead.` : 'No time is open now. An Admin sets the weekly hours in Settings.');
/** While a lead is open to the first wave of Sales only (0282). */
export const OPENS = (time: string): string => `This lead is open to a colleague first. It opens to you at ${time} if nobody took it.`.replace(/([ap]\.m\.)\./g, '$1');
export const CALL_FIRST = 'Call first: this person left a phone number. Save what came of the call, also when nobody answered. Then you can write.';
