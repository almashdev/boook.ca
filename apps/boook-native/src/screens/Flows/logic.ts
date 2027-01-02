// Screen logic of the flows slice: pure functions with the site's own words (no React Native import, so node --test runs them).
import { stayTimes } from '../../words.ts';
import type { Card, Listing, PriceUnit, Review, Rewards } from '../../api-flows.ts';

export const dollars = (cents: number, exact = false): string => { const d = exact || cents % 100 !== 0 ? 2 : 0; return `$${(cents / 100).toLocaleString('en-CA', { maximumFractionDigits: d, minimumFractionDigits: d })}`; };
export const signed = (cents: number): string => (cents < 0 ? `-${dollars(-cents, true)}` : dollars(cents, true));
export function nightsBetween(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b) return 0;
  const x = Date.parse(`${a}T00:00:00Z`), y = Date.parse(`${b}T00:00:00Z`);
  return !Number.isFinite(x) || !Number.isFinite(y) || y <= x ? 0 : Math.round((y - x) / 86_400_000);
}
export function estimateCents(price: number, unit: PriceUnit, nights: number, guests: number): number {
  if (unit === 'night' || unit === 'day') return price * Math.max(nights, 1);
  if (unit === 'person') return price * Math.max(guests, 1);
  return price;
}
export const nightsOverlap = (aIn: string, aOut: string, bIn: string, bOut: string): boolean => aIn < bOut && bIn < aOut;
export const unitLabel = (u: string): string => ({ night: 'night', day: 'day', evening: 'evening', person: 'person', 'half-day': 'half day', hour: 'hour' }[u] ?? u);
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2026-11-08" as "Sun, Nov 8, 2026", as the site writes a calendar date. */
export function calendarDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${DAY[new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)).getUTCDay()]}, ${MON[+m[2]! - 1]} ${+m[3]!}, ${m[1]}` : '';
}
/** Today in Toronto as a calendar date. The phone's own clock may already be on the next day. */
export function torontoToday(now = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export const monthYear = (iso: string): string => { const m = /^(\d{4})-(\d{2})/.exec(iso); return m ? `${MONTHS[+m[2]! - 1]} ${m[1]}` : ''; };
export const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;

export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
export const stillNeeded = (m: string[]): string => `Still needed: ${m.join(', ')}.`;
export const stillNeededAnd = (m: string[]): string => `Still needed: ${m.join(' and ')}.`;

export interface RequestFields { check_in: string; check_out: string; guests: number; name: string; email: string }
/** What the stay request form still needs, in the site's words and order. */
export function requestMissing(f: RequestFields, maxGuests: number): string[] {
  const m: string[] = [];
  if (!f.check_in) m.push('Check-in date');
  if (!f.check_out) m.push('Check-out date');
  else if (f.check_in && f.check_out <= f.check_in) m.push('A check-out date after check-in');
  if (f.guests > maxGuests) m.push(`${maxGuests} guests or fewer`);
  if (!f.name.trim()) m.push('Full name');
  if (!EMAIL.test(f.email.trim())) m.push('Email address');
  return m;
}
/** The owner application and the contact form need a name and an email address. */
export function applyMissing(f: { name: string; email: string }): string[] {
  return [!f.name.trim() && 'your name', !EMAIL.test(f.email.trim()) && 'an email address'].filter(Boolean) as string[];
}
export const HEARD = ['Google or another search', 'A friend or family', 'Instagram, TikTok or Facebook', 'A listing site', 'I stayed with BOOOK before', 'Something else'];
export const CONTACT_ROLES: Array<[string, string]> = [['Property Owner', 'property_owner'], ['Vehicle Owner', 'vehicle_owner'], ['Investor', 'investor'], ['Guest', 'guest'], ['Traveler', 'guest']];
export const OWNER_FIELDS: Array<[string, string]> = [['city', 'City of the property'], ['properties', 'How many properties'], ['listed', 'Listed anywhere now? (Airbnb, VRBO, none)']];
export const PARTNER_FIELDS: Array<[string, string]> = [['business', 'Business name (if any)'], ['kind', 'What you do (agent, cleaner, concierge, host)'], ['audience', 'Who you would refer']];
export const CATEGORY: Record<string, string> = { property: 'Property', vehicle: 'Vehicle', boat: 'Boat', club: 'Club & Lounge', event: 'Event', chauffeur: 'Chauffeur' };

/** "2027-01-03" and "2027-01-06" as "Jan 3 to 6, 2027", and "16:00" as "4:00 p.m.", as the site writes them (src/lib/dates.ts). */
export function dayRange(from: string, to: string): string {
  const p = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? { y: m[1]!, m: MON[+m[2]! - 1]!, d: +m[3]! } : null; }, a = p(from), b = p(to);
  if (!a || !b) return '';
  return a.y !== b.y ? `${a.m} ${a.d}, ${a.y} to ${b.m} ${b.d}, ${b.y}` : `${a.m} ${a.d} to ${a.m === b.m ? '' : `${b.m} `}${b.d}, ${a.y}`;
}
export function clock12(t: string): string {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)/.exec(t);
  return m ? `${+m[1]! % 12 || 12}:${m[2]} ${+m[1]! < 12 ? 'a.m.' : 'p.m.'}` : t;
}
/** The compare rows of the saved places: basics first, then each amenity with a tick or "Not listed". */
export function compareRows(cards: Card[]): Array<[string, string[]]> {
  const n = (v: number | null) => (v === null ? 'Not listed' : String(v)), have = (a: string) => cards.filter((c) => c.amenities.includes(a)).length;
  const names = [...new Set(cards.flatMap((c) => c.amenities))].sort((a, b) => have(b) - have(a) || a.localeCompare(b));
  return [['Price', cards.map((c) => `${dollars(c.price_cents)} / ${unitLabel(c.price_unit)}`)], ['Where', cards.map((c) => c.location)], ['Guests', cards.map((c) => `Up to ${c.max_guests}`)],
    ['Bedrooms', cards.map((c) => (c.bedrooms === 0 ? 'Studio' : n(c.bedrooms)))], ['Beds', cards.map((c) => n(c.beds))], ['Bathrooms', cards.map((c) => n(c.baths))],
    ...names.map((a): [string, string[]] => [a, cards.map((c) => (c.amenities.includes(a) ? 'Yes' : 'Not listed'))])];
}
/** The saved list as the phone keeps it: clean, each once, 60 at most, and inside the 2 KB a keychain item holds. */
export function savedList(v: unknown): string[] {
  const out: string[] = []; let size = 2;
  for (const s of Array.isArray(v) ? v : []) {
    if (typeof s !== 'string' || !/^[a-z0-9][a-z0-9-]{1,99}$/.test(s) || out.includes(s)) continue;
    size += s.length + 3; if (out.length >= 60 || size > 1900) break;
    out.push(s);
  }
  return out;
}
/** "The details" of a place, as the site lists them. */
export function listingFacts(l: Listing): Array<[string, string]> {
  const f: Array<[string, string]> = [];
  if (l.property_type_label) f.push(['Type', l.property_type_label]);
  if (l.bedrooms !== null) f.push(['Bedrooms', String(l.bedrooms)]);
  if (l.beds !== null) f.push(['Beds', String(l.beds)]);
  if (l.baths !== null) f.push(['Bathrooms', String(l.baths)]);
  f.push(['Guests', `Up to ${l.max_guests}`]);
  if (l.category === 'property' && l.check_in_time) f.push(['Check-in', `From ${clock12(l.check_in_time)}`]);
  if (l.category === 'property' && l.check_out_time) f.push(['Check-out', `By ${clock12(l.check_out_time)}`]);
  if (l.monthly_price_cents) f.push(['Monthly', `${dollars(l.monthly_price_cents)} per month`]);
  return f;
}
const SOURCE: Record<string, string> = { google: 'Google', airbnb: 'Airbnb', vrbo: 'VRBO' };
export const reviewByline = (r: Review): string => `by ${r.author}${r.stayed_on ? `, stayed ${monthYear(r.stayed_on)}` : ''}${r.source !== 'boook' ? `, from ${SOURCE[r.source] ?? 'another site'}` : ''}`;

export const REQUEST_WORDS: Record<string, [string, string]> = {
  requested: ['We are checking the calendar', 'Nothing is charged at this step. We reply by email.'],
  needs_info: ['We need one more thing from you', 'Reply to our email with the answer and we carry on.'],
  offered: ['Your offer is ready', 'Read the price, sign the stay agreement and pay on one page.'],
  accepted: ['Signed: payment is next', 'Pay the total to confirm your stay.'],
  confirmed: ['Your stay is confirmed', 'The address and how to get in arrive by email before check-in.'],
  checked_in: ['You are checked in', 'Enjoy your stay. Write or call if you need anything.'],
  checked_out: ['You have checked out', 'Thank you for staying with us.'],
  declined: ['These dates are taken', 'Reply with other dates, or browse similar places.'],
  cancelled: ['This request is cancelled', 'Nothing was charged. You are welcome back any time.'],
  completed: ['This stay is complete', 'Thank you for staying with us.']
};
export function requestWords(status: string, replyPromise: string | null, past = false): { title: string; line: string } {
  if (past) return { title: 'These dates have passed', line: status === 'accepted' ? 'You owe nothing for them. Reply to our email and we find you another place or other dates.' : 'Nothing was charged. Pick other dates, or reply to our email and we find a place for you.' };
  const [title, line] = REQUEST_WORDS[status] ?? REQUEST_WORDS.requested!;
  return { title, line: `${line} ${status === 'requested' && replyPromise ? `${replyPromise}.` : ''}`.trim() };
}

export function offerTitle(o: { paid: boolean; signed: boolean; due_cents?: number; shut?: string | null }, done = false): string { return o.signed && o.shut ? 'These dates are not open' : o.paid && o.signed ? (o.due_cents && !done ? 'One payment is left' : 'Your stay is confirmed') : o.signed ? 'One step left: payment' : 'Your offer'; }
export const offerLead = (o: { listing: { title: string; location: string }; check_in: string; check_out: string; quote: { nights: number }; guests: number; in_time?: string; out_time?: string }): string =>
  `${o.listing.title}, ${o.listing.location}. ${calendarDay(o.check_in)} to ${calendarDay(o.check_out)}, ${plural(o.quote.nights, 'night')}, ${plural(o.guests, 'guest')}.${stayTimes(o.in_time, o.out_time)}`;
/** An offer nobody can sign any more: it ended, was taken back or was replaced. */
export const offerEnded = (o: { signed: boolean; expired: boolean; status: string }): boolean => !o.signed && (o.expired || o.status !== 'sent');
/** Which of the three states the offer's action area is in. */
export function offerAction(o: { signed: boolean; paid: boolean; due_cents?: number; expired: boolean; status: string; etransfer: unknown; shut?: string | null }): 'sign' | 'etransfer' | 'pay' | 'none' {
  if (o.shut) return 'none';
  if (!offerEnded(o) && !o.signed) return 'sign';
  if (o.signed && (!o.paid || (o.due_cents ?? 0) > 0)) return o.etransfer ? 'etransfer' : 'pay';
  return 'none';
}

/** The rewards page's questions, with the numbers from the database (the site's own sentences). */
export function rewardsFaq(r: Rewards['rules']): Array<{ question: string; answer: string }> {
  const n = (v: number) => v.toLocaleString('en-CA');
  return [
    { question: 'How do I join BOOOK Rewards?', answer: 'You are a member from your first stay request. Points show in your account once a stay is complete.' },
    { question: 'What earns points?', answer: `Every dollar of the nights of a completed stay earns ${r.points_per_dollar} point, after discounts and refunds. Taxes, the cleaning fee and the damage deposit never earn points.` },
    { question: 'How do I use my points?', answer: `Turn ${n(r.min_redeem)} points or more into a code of your own in your account: 100 points are ${dollars(r.cents_per_100)}. Write the code in the message of your next stay request and it comes off the nights in your offer. A code lasts ${r.code_days} days; an unused one gives its points back.` },
    { question: 'Do points end?', answer: `Points end ${r.expire_months} months after your last stay or code. We email you a month before.` },
    { question: 'How are tiers worked out?', answer: 'By the points you earned in the last 12 months. Using points never lowers your tier.' }
  ];
}
export const DEFAULT_RULES: Rewards['rules'] = { points_per_dollar: 1, cents_per_100: 100, min_redeem: 500, code_days: 90, expire_months: 12, black_credit_cents: 0 };

/** The month grid of the date picker: leading blanks, then each day as an ISO date. */
export function monthGrid(year: number, month: number): Array<string | null> {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay(), days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: Array<string | null> = Array.from({ length: first }, () => null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  return cells;
}
export const monthTitle = (year: number, month: number): string => `${MONTHS[month]} ${year}`;
/** A day a person may pick: not before `min`, and not a night already taken when picking a check-in. */
export const dayPickable = (day: string, min: string, taken: Array<[string, string]> = []): boolean => day >= min && !taken.some(([a, b]) => day >= a && day < b);

/** The unsubscribe link the app was opened with (/api/unsubscribe?e=..&t=..), as its two parts. */
export function unsubscribeParts(url: string): { e: string; t: string } | null {
  const m = /[?&]e=([^&#]+)/.exec(url), t = /[?&]t=([^&#]+)/.exec(url);
  try { return m && t ? { e: decodeURIComponent(m[1]!), t: decodeURIComponent(t[1]!) } : null; } catch { return null; }
}

/** The date n nights after a YYYY-MM-DD day (the weekly stay tip's Add nights button). */
export const addNightsTo = (d: string, n: number): string => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
