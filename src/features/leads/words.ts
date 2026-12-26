import { sourceWords } from '@almash/kit/leads';

// BOOOK's own names of its public forms, for the staff pages, the emails and the app (kit leads, REQ-123). `finish` false: never an
// email about it (a business fills it).
export const LEAD_FORMS: Record<string, { name: string; finish: boolean; at: string }> = {
  stay_request: { name: 'Stay request', finish: true, at: '/book' }, contact: { name: 'Contact form', finish: true, at: '/contact' },
  supply_request: { name: 'Request to a local business', finish: true, at: '/book' }, dates_open: { name: 'Date alert', finish: true, at: '/book' },
  owner_application: { name: 'Owner application', finish: true, at: '/list-your-property' }, partner_application: { name: 'Partner application', finish: true, at: '/partners' },
  game_claim: { name: 'Prize claim', finish: false, at: '/' }, supply_claim: { name: 'Business claim', finish: false, at: '/find' }, supply_join: { name: 'New listing', finish: false, at: '/list-your-property' }
};
export const LEAD_FORM_NAMES: Record<string, string> = { ...Object.fromEntries(Object.entries(LEAD_FORMS).map(([k, v]) => [k, v.name])), photo_box: 'Phone box on the photos', missed_call: 'Missed call', long_look: 'Long look at a page', concierge_partner: 'Concierge partner' };
/** Where a lead came from. These sources say the same as their form, so the form is named once. */
export const leadFrom = (l: { source: string; form: string }): string => sourceWords(['contact_form', 'prize_game'].includes(l.source) ? { ...l, source: l.form } : l, LEAD_FORM_NAMES);
export interface PhoneBoxRules { photos: boolean; free: number; skip: boolean }
/** The setting as the kit's rules. The box on the calendar stays off: BOOOK shows every open day. */
export const boxRules = (r: PhoneBoxRules) => ({ photos: r.photos, dates: false, free: r.free, skip: r.skip });
/** What a form kept beside the lead, as lines a person reads: a stored time in the portal's own words, no internal ids. */
export const leadDetail = (detail: Record<string, unknown> | null | undefined, words: (s: string) => string, when: (iso: string) => string): Array<[string, string]> => Object.entries(detail ?? {})
  .filter(([k, v]) => ['string', 'number', 'boolean'].includes(typeof v) && !/(^|_)id$/.test(k))
  .map(([k, v]) => [words(k), typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:/.test(v) ? when(v) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v)]);
