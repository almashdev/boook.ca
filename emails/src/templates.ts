import { layout, plain, type Block, type Ctx } from './theme.ts';

// Every email BOOOK sends, by code (emails/catalogue.json lists when each goes out). Data in, subject + html + text out.
export type Category = 'transactional' | 'marketing' | 'staff';
export interface Mail { subject: string; html: string; text: string; category: Category }
export interface StayData { name?: string | null; number: string; listing: string; checkIn: string; checkOut: string; guests: number; estimate?: string | null; token: string; reply?: string | null }
export interface EnquiryData { name?: string | null; about?: string | null }
export interface PrizeData { name?: string | null; prize: string; code: string; expires: string }
export interface StaffData { number?: string | null; listing?: string | null; checkIn?: string | null; checkOut?: string | null; guests?: number | null; source?: string | null; url: string; clashes?: string[] }

const hi = (name?: string | null) => (name?.trim() ? `Hi ${name.trim().split(/\s+/)[0]},` : 'Hello,');
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const stayFacts = (d: StayData): Array<[string, string]> => [['Request', d.number], ['Place', d.listing], ['Check-in', day(d.checkIn)], ['Check-out', day(d.checkOut)], ['Guests', String(d.guests)],
  ...(d.estimate ? [['Estimate', `${d.estimate} before taxes and fees`] as [string, string]] : [])];
const WHY_GUEST = 'You are getting this email because you sent a stay request on boook.ca.';
const WHY_FORM = 'You are getting this email because you sent a form on boook.ca.';
const WHY_STAFF = 'You are getting this email because your role at BOOOK answers requests.';

type Builder<T> = (d: T, c: Ctx) => { subject: string; category: Category; block: Block };
const mine = (d: StayData, c: Ctx) => ({ label: 'See my request', href: `${c.origin}/my-request/${d.token}` });

export const TEMPLATES = {
  stay_request_received: ((d, c) => ({ subject: `We have your stay request ${d.number}`, category: 'transactional', block: {
    heading: 'We have your stay request', lines: [hi(d.name), `Thanks for asking about ${d.listing}. We are checking the calendar now.${c.replyPromise ? ` ${c.replyPromise}.` : ''}`, 'Nothing is charged at this step. We confirm the dates and the total in writing first.'],
    facts: stayFacts(d), button: mine(d, c), why: WHY_GUEST } })) as Builder<StayData>,
  stay_request_needs_info: ((d, c) => ({ subject: `One question about your stay request ${d.number}`, category: 'transactional', block: {
    heading: 'We need one more thing', lines: [hi(d.name), `To finish your request for ${d.listing}, please reply to this email with the answer.`], quote: d.reply, facts: stayFacts(d), button: mine(d, c), why: WHY_GUEST } })) as Builder<StayData>,
  stay_request_confirmed: ((d, c) => ({ subject: `Your dates are confirmed: ${d.number}`, category: 'transactional', block: {
    heading: 'Your dates are confirmed', lines: [hi(d.name), `Good news: ${d.listing} is yours for these dates. We will email the next steps for payment and check-in.`], quote: d.reply, facts: stayFacts(d), button: mine(d, c), why: WHY_GUEST } })) as Builder<StayData>,
  stay_request_declined: ((d, c) => ({ subject: `About your stay request ${d.number}`, category: 'transactional', block: {
    heading: 'These dates are taken', lines: [hi(d.name), `${d.listing} is booked for some of the nights you asked for. Reply with other dates, or browse similar places and we will match you.`], quote: d.reply, facts: stayFacts(d),
    button: { label: 'Browse places', href: `${c.origin}/book` }, why: WHY_GUEST } })) as Builder<StayData>,
  stay_request_cancelled: ((d, c) => ({ subject: `Your stay request ${d.number} is cancelled`, category: 'transactional', block: {
    heading: 'Your request is cancelled', lines: [hi(d.name), `Your request for ${d.listing} is cancelled. Nothing was charged. You are welcome back any time.`], quote: d.reply, facts: stayFacts(d),
    button: { label: 'Browse places', href: `${c.origin}/book` }, why: WHY_GUEST } })) as Builder<StayData>,
  enquiry_received: ((d, c) => ({ subject: 'We have your message', category: 'transactional', block: {
    heading: 'We have your message', lines: [hi(d.name), `Thanks for writing to BOOOK${d.about ? ` about ${d.about}` : ''}. A person on our team reads every message.${c.replyPromise ? ` ${c.replyPromise}.` : ''}`],
    button: { label: 'Browse stays and experiences', href: `${c.origin}/book` }, why: WHY_FORM } })) as Builder<EnquiryData>,
  prize_code: ((d, c) => ({ subject: `Your BOOOK prize: ${d.prize}`, category: 'transactional', block: {
    heading: 'Your prize is saved', lines: [hi(d.name), `You won ${d.prize}. Add the code to your stay request message, or tell us on the phone, and we apply it to your offer.`],
    facts: [['Code', d.code], ['Valid until', day(d.expires)]], button: { label: 'Pick a place', href: `${c.origin}/book` }, why: 'You are getting this email because you claimed a prize on boook.ca.' } })) as Builder<PrizeData>,
  staff_stay_request_new: ((d, c) => ({ subject: `New stay request ${d.number ?? ''}`.trim(), category: 'staff', block: {
    heading: 'New stay request', lines: ['A guest asked for dates. Open it to check the calendar and answer.'],
    facts: [['Request', d.number ?? ''], ['Place', d.listing ?? ''], ['Check-in', d.checkIn ? day(d.checkIn) : ''], ['Check-out', d.checkOut ? day(d.checkOut) : ''], ['Guests', String(d.guests ?? '')]],
    button: { label: 'Open the request', href: `${c.origin}${d.url}` }, why: WHY_STAFF } })) as Builder<StaffData>,
  staff_calendar_conflict: ((d, c) => ({ subject: `Dates clash on ${d.number ?? 'a request'}`, category: 'staff', block: {
    heading: 'Dates clash on the calendar', lines: [`Request ${d.number ?? ''} for ${d.listing ?? 'a listing'} overlaps:`, ...(d.clashes ?? []), 'Open it to move the dates, remove the block or decline.'],
    button: { label: 'Open the request', href: `${c.origin}${d.url}` }, why: WHY_STAFF } })) as Builder<StaffData>,
  staff_enquiry_new: ((d, c) => ({ subject: 'New enquiry on boook.ca', category: 'staff', block: {
    heading: 'New enquiry', lines: [`A new lead came in from ${d.source ?? 'the site'}. Open it to take it and reply.`],
    button: { label: 'Open the lead', href: `${c.origin}${d.url}` }, why: WHY_STAFF } })) as Builder<StaffData>
};
export type Code = keyof typeof TEMPLATES;
export function render<K extends Code>(code: K, data: Parameters<(typeof TEMPLATES)[K]>[0], c: Ctx): Mail {
  const b = (TEMPLATES[code] as Builder<unknown>)(data, c);
  return { subject: b.subject, category: b.category, html: layout(b.block, c), text: plain(b.block, c) };
}
