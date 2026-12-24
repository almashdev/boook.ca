// The account screens' logic, with no React Native import so node --test runs it. Words are the site's.
import type { PropertyForm, Property, Rewards } from '../../api-account.ts';

export const money = (c: number | null | undefined) => { const v = c || 0; const s = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(Math.abs(v) / 100); return v < 0 ? `-${s}` : s; };
/** A calendar date as the site's owner pages write it: "Nov 8, 2026". */
export const day = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');
export const month = (iso: string) => new Date(`${iso.slice(0, 7)}-01T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', timeZone: 'UTC' });
/** A moment in Toronto time: "Nov 8, 2026, 3:05 p.m." */
export const dayClock = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Toronto' }) : '');
export const points = (n: number) => n.toLocaleString('en-CA');
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const STAY_WORDS: Record<string, string> = { requested: 'We are checking your dates', needs_info: 'We asked you a question', offered: 'Offer ready: sign and pay', accepted: 'Signed: payment is next', confirmed: 'Confirmed',
  checked_in: 'You are checked in', checked_out: 'Checked out', completed: 'Finished', declined: 'Dates not available', cancelled: 'Cancelled' };
export const OWNER_WORDS: Record<string, string> = { draft: 'Draft', live: 'Live on BOOOK', hidden: 'Offline', submitted: 'With our team for review', changes: 'Changes asked', approved: 'Approved',
  confirmed: 'Confirmed', checked_in: 'Guests in', checked_out: 'Ended', completed: 'Ended', cancelled: 'Cancelled', pending: 'Waiting', held: 'On hold', sending: 'Sending', sent: 'Sent', failed: 'Failed',
  canceled: 'Cancelled', reversed: 'Returned', signed: 'Signed', superseded: 'Replaced', void: 'Withdrawn', asked: 'Asked', declined: 'Declined', earned: 'Earned, being checked' };
export const PAYMENT_KIND: Record<string, string> = { stay: 'Payment', extra: 'Extra charge', refund: 'Refund', deposit_hold: 'Damage deposit hold', tip: 'Tip for the team' };
export const CLAIM_WORDS: Record<string, string> = { sent: 'Waiting for you', disputed: 'You disagreed: Finance is looking again', paid: 'Paid, thank you', written_off: 'Closed', withdrawn: 'Withdrawn' };
export const CODE_WORDS: Record<string, string> = { open: 'Ready to use', used: 'Used on a stay', ended: 'Ended, points given back', cancelled: 'Given back' };
export const ISSUE_KINDS: Array<[string, string]> = [['access', 'I cannot get in'], ['heating_cooling', 'Heating or cooling'], ['plumbing', 'Water or plumbing'], ['safety', 'Safety'], ['appliance', 'An appliance is not working'], ['wifi', 'Wifi'],
  ['cleanliness', 'Not clean'], ['damage', 'Something is damaged'], ['noise', 'Noise or neighbours'], ['other', 'Something else']];
export const PROPERTY_TYPES: Array<[string, string]> = [['condo', 'Condo'], ['house', 'House'], ['townhouse', 'Townhouse'], ['loft', 'Loft'], ['studio', 'Studio'], ['penthouse', 'Penthouse'], ['basement-apartment', 'Basement apartment'],
  ['suite', 'Suite'], ['cottage', 'Cottage'], ['cabin', 'Cabin'], ['chalet', 'Chalet'], ['villa', 'Villa']];
export const EVIDENCE_WORDS: Record<string, string> = { checkin_photo: 'Check-in photos', checkout_photo: 'Check-out photos', checklist: 'Cleaner checklist', timeline: 'Stay timeline', document: 'A document (invoice, notice)', upload: 'A photo or document', note: 'Note' };
export const isPhoto = (e: { key: string | null; content_type: string | null }) => !!e.key && (e.content_type === 'image/jpeg' || e.content_type === 'image/png');

export type Check = { ok: true } | { ok: false; error: string };
const bad = (error: string): Check => ({ ok: false, error });
const good: Check = { ok: true };

export function checkName(name: string): Check { return name.trim().length >= 2 ? good : bad('Type your name as it is on your photo ID.'); }
export function checkPhone(phone: string, required = true): Check {
  const d = phone.replace(/\D/g, '');
  if (!phone.trim()) return required ? bad('Type your mobile phone number.') : good;
  return d.length === 10 || (d.length === 11 && d.startsWith('1')) ? good : bad('That phone number does not look right. Please check it.');
}
export const checkDelete = (word: string): Check => (word.trim().toLowerCase() === 'delete' ? good : bad('Type the word delete to confirm.'));
export function checkChargeAnswer(agree: boolean, answer: string): Check { return agree || answer.trim().length >= 20 ? good : bad('Say in a few sentences why the charge is not right (at least 20 characters).'); }
export function checkClaimAnswer(text: string): Check { return text.trim().length >= 10 ? good : bad('Say why you disagree (at least 10 characters).'); }
export function checkIssue(category: string, body: string): Check {
  if (!category) return bad('Pick what it is about.');
  return body.trim().length >= 5 ? good : bad('Say what is wrong (at least 5 characters).');
}
export function checkReview(rating: number): Check { return rating >= 1 && rating <= 5 ? good : bad('Pick 1 to 5 stars for your stay overall.'); }
export function checkBank(b: { holder: string; institution_no: string; transit_no: string; account_no: string }): Check {
  if (b.holder.trim().length < 2) return bad('Type the name on the account.');
  if (!/^\d{3}$/.test(b.institution_no)) return bad('The institution number is 3 digits.');
  if (!/^\d{5}$/.test(b.transit_no)) return bad('The transit number is 5 digits.');
  const n = b.account_no.replace(/\D/g, '');
  return n.length >= 7 && n.length <= 12 ? good : bad('The account number is 7 to 12 digits.');
}
export const checkNewProperty = (address: string, city: string): Check => (address.trim().length < 6 ? bad('Type the street address, with the unit number.') : !city ? bad('Pick the city.') : good);
export function checkDates(from: string, to: string, requireTo = true): Check {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(from) || (requireTo || to) && !re.test(to)) return bad('Type dates as year-month-day, for example 2027-03-14.');
  return !to || to > from ? good : bad('The last day must be after the first.');
}
export const checkOffline = (from: string, to: string, reason: string): Check => { const d = checkDates(from, to, false); return !d.ok ? d : reason.trim().length >= 3 ? good : bad('Say why (at least 3 characters).'); };
export const checkAgreement = (name: string, agree: boolean): Check => (!agree ? bad('Tick the box to say you have read and agree.') : name.trim().length < 2 ? bad('Type your full name.') : good);

/** Points the guest may turn into a code: whole hundreds, from the minimum up to the balance. Null when not enough. */
export function redeemRange(r: Pick<Rewards, 'balance' | 'rules'>): { min: number; max: number; step: number } | null {
  const max = Math.floor(r.balance / 100) * 100;
  return r.balance < r.rules.min_redeem || max < r.rules.min_redeem ? null : { min: r.rules.min_redeem, max, step: 100 };
}
export function checkRedeem(points: number, r: Pick<Rewards, 'balance' | 'rules'>): Check {
  const range = redeemRange(r);
  if (!range) return bad(`From ${points_(r.rules.min_redeem)} points you can make a code: 100 points are ${money(r.rules.cents_per_100)}.`);
  return Number.isInteger(points) && points >= range.min && points <= range.max && points % range.step === 0 ? good : bad(`Use ${points_(range.min)} to ${points_(range.max)} points, in hundreds.`);
}
const points_ = points;
export const checkBirthday = (v: string): Check => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && v < new Date().toISOString().slice(0, 10) ? good : bad('Type your date of birth as year-month-day.'));

/** The property form as text fields, from the property (prices in dollars). */
export function propertyForm(p: Property): PropertyForm {
  const dollars = (c: number | null) => (c === null || c === undefined ? '' : String(c / 100));
  return { title: p.title, description: p.description ?? '', bedrooms: p.bedrooms === null ? '' : String(p.bedrooms), beds: p.beds === null ? '' : String(p.beds), baths: p.baths === null ? '' : String(p.baths),
    max_guests: String(p.max_guests), amenities: (p.amenities ?? []).join(', '), house_rules: p.house_rules ?? '', price: p.price_cents > 0 ? dollars(p.price_cents) : '', owner_min: dollars(p.owner_min_cents), owner_max: dollars(p.owner_max_cents) };
}
export const propertyEditable = (p: Pick<Property, 'review'>) => p.review === 'draft' || p.review === 'changes';
/** What a save sends: while the property is with our team or live, only the price limits change (the words go through us). */
export function propertyPayload(p: Property, f: PropertyForm): Partial<PropertyForm> { return propertyEditable(p) ? f : { owner_min: f.owner_min, owner_max: f.owner_max }; }
export const checkPrices = (min: string, max: string): Check => {
  const a = min.trim() === '' ? null : Number(min), b = max.trim() === '' ? null : Number(max);
  if ((a !== null && !(a >= 0)) || (b !== null && !(b >= 0))) return bad('Prices are numbers in dollars.');
  return a !== null && b !== null && a > b ? bad('The lowest price cannot be higher than the highest.') : good;
};

/** Which parts of a stay the guest sees, from what the server says is open (the database decides; this only picks sections). */
export function staySections(status: string, o: { more: boolean; ops: boolean; checkin: boolean }) {
  const open = ['requested', 'needs_info', 'offered', 'accepted', 'confirmed'].includes(status);
  return { offer: ['offered', 'accepted'].includes(status), checkin: ['confirmed', 'checked_in'].includes(status), messages: o.more && ['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out', 'completed'].includes(status),
    secondContact: open, cancel: open, visits: o.checkin };
}
export function stayLine(s: { check_in: string; check_out: string; guests: number; total_cents: number }) { return `${day(s.check_in)} to ${day(s.check_out)}, ${plural(s.guests, 'guest')}, ${money(s.total_cents)}`; }

/** Pull-down actions (owner: lists do more than refresh). Each list names its own. */
export const PULL = {
  stays: [{ id: 'search', label: 'Search' }, { id: 'new', label: 'Find a place' }, { id: 'filter', label: 'Open stays' }],
  updates: [{ id: 'search', label: 'Search' }, { id: 'unread', label: 'Unread only' }],
  ownerStays: [{ id: 'search', label: 'Search' }, { id: 'filter', label: 'Coming up' }],
  statements: [{ id: 'search', label: 'Search' }],
  documents: [{ id: 'search', label: 'Search' }, { id: 'filter', label: 'To sign' }],
  properties: [{ id: 'search', label: 'Search' }, { id: 'new', label: 'Add a property' }],
  investorDocs: [{ id: 'search', label: 'Search' }]
};
/** Filters the rows by what was typed (case folded, any field). */
export function matches<T>(rows: T[], q: string, text: (r: T) => string): T[] { const n = q.trim().toLowerCase(); return n ? rows.filter((r) => text(r).toLowerCase().includes(n)) : rows; }

/** A QR matrix (rows of 0 and 1) as horizontal runs of dark modules, so the native view draws few boxes. */
export function qrRuns(rows: string[]): Array<{ y: number; x: number; w: number }> {
  const runs: Array<{ y: number; x: number; w: number }> = [];
  rows.forEach((row, y) => { let x = 0; while (x < row.length) { if (row[x] === '1') { let w = 1; while (row[x + w] === '1') w++; runs.push({ y, x, w }); x += w; } else x++; } });
  return runs;
}

/** Where a link into the app goes. */
export type AccountTarget = { portal: 'guest'; screen: 'stays' | 'stay' | 'updates' | 'profile' | 'rewards' | 'notifications' | 'more'; number?: string; at?: 'guide' }
  | { portal: 'owner'; screen: 'home' | 'stays' | 'statements' | 'statement' | 'payouts' | 'documents' | 'updates' | 'profile' | 'property' | 'new' | 'sign' | 'more'; id?: string; at?: 'guide' | 'performance' }
  | { portal: 'investor'; screen: 'home' | 'documents' | 'updates' | 'link'; token?: string }
  | { portal: 'partner'; id: string; key: string };
export function parseAccountLink(url: string): AccountTarget | null {
  const path = url.replace(/^https?:\/\/[^/]*/i, '').replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[?#]/)[0]!.replace(/^\/+|\/+$/g, '');
  const s = path.split('/');
  if (s[0] === 'account') {
    if (s.length === 1) return { portal: 'guest', screen: 'stays' };
    if (s[1] === 'stays' && /^BK-\d{4,9}$/.test(s[2] ?? '')) return { portal: 'guest', screen: 'stay', number: s[2], ...(s[3] === 'guide' ? { at: 'guide' as const } : {}) };
    if (['updates', 'profile', 'rewards', 'notifications'].includes(s[1]!) && s.length === 2) return { portal: 'guest', screen: s[1] as 'updates' };
    if (s[1] === 'house' && s.length === 3) return { portal: 'guest', screen: 'stays' }; // the code inside a property: the house guide is on the stay
  }
  if (s[0] === 'owner') {
    const uuid = /^[0-9a-f-]{36}$/;
    if (s.length === 1) return { portal: 'owner', screen: 'home' };
    if (s.length === 2 && s[1] === 'performance') return { portal: 'owner', screen: 'home', at: 'performance' }; // the figures are on the home screen, open
    if (s.length === 2 && ['stays', 'statements', 'payouts', 'documents', 'updates', 'profile'].includes(s[1]!)) return { portal: 'owner', screen: s[1] as 'stays' };
    if (s[1] === 'statements' && uuid.test(s[2] ?? '') && s.length === 3) return { portal: 'owner', screen: 'statement', id: s[2] };
    if (s[1] === 'properties' && s[2] === 'new' && s.length === 3) return { portal: 'owner', screen: 'new' };
    if (s[1] === 'properties' && uuid.test(s[2] ?? '')) return s.length === 3 ? { portal: 'owner', screen: 'property', id: s[2] } : s.length === 4 && s[3] === 'sign' ? { portal: 'owner', screen: 'sign', id: s[2] } : s.length === 4 && s[3] === 'guide' ? { portal: 'owner', screen: 'property', id: s[2], at: 'guide' } : null; // the house guide is a part of the property screen
  }
  if (s[0] === 'investor') {
    if (s.length === 1) return { portal: 'investor', screen: 'home' };
    if (s.length === 2 && (s[1] === 'documents' || s[1] === 'updates')) return { portal: 'investor', screen: s[1] };
    if (s.length === 3 && s[1] === 'in' && /^[A-Za-z0-9_-]{43}$/.test(s[2]!)) return { portal: 'investor', screen: 'link', token: s[2] };
  }
  if (s[0] === 'partners' && s[1] === 'portal' && s.length === 4 && /^[0-9a-f-]{36}$/.test(s[2]!) && /^[a-f0-9]{64}$/.test(s[3]!)) return { portal: 'partner', id: s[2]!, key: s[3]! };
  return null;
}
/** The site address of an account screen: the opposite of parseAccountLink. */
export function accountPath(t: AccountTarget): string {
  if (t.portal === 'partner') return `/partners/portal/${t.id}/${t.key}`;
  if (t.portal === 'investor') return t.screen === 'link' ? `/investor/in/${t.token ?? ''}` : t.screen === 'home' ? '/investor' : `/investor/${t.screen}`;
  if (t.portal === 'guest') return t.screen === 'stays' || t.screen === 'more' ? '/account' : t.screen === 'stay' ? `/account/stays/${t.number ?? ''}${t.at ? '/guide' : ''}` : `/account/${t.screen}`;
  switch (t.screen) {
    case 'home': case 'more': return t.at === 'performance' ? '/owner/performance' : '/owner';
    case 'statement': return `/owner/statements/${t.id ?? ''}`;
    case 'property': return `/owner/properties/${t.id ?? ''}${t.at === 'guide' ? '/guide' : ''}`;
    case 'sign': return `/owner/properties/${t.id ?? ''}/sign`;
    case 'new': return '/owner/properties/new';
    default: return `/owner/${t.screen}`;
  }
}

/** The stay as a calendar file (the site's "Add the stay to my calendar"). Dates only, so the file never carries the way in. */
export function stayIcs(s: { number: string; check_in: string; check_out: string; listing: { title: string; location: string } }): string {
  const d = (v: string) => v.slice(0, 10).replace(/-/g, '');
  const esc = (v: string) => v.replace(/[\;,]/g, (m) => `\\${m}`).replace(/\r?\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BOOOK//Stay//EN', 'BEGIN:VEVENT', `UID:${s.number}@boook.ca`, `DTSTAMP:${d(new Date().toISOString())}T000000Z`, `DTSTART;VALUE=DATE:${d(s.check_in)}`, `DTEND;VALUE=DATE:${d(s.check_out)}`,
    `SUMMARY:${esc(`Stay at ${s.listing.title}`)}`, `LOCATION:${esc(s.listing.location)}`, `DESCRIPTION:${esc(`BOOOK stay ${s.number}`)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
/** Days left to answer a charge, as words. */
export function answerWords(c: { status: string; answered_at: string | null; decided_at: string | null; created_at: string; answer_by: string | null; collected_cents: number }): string {
  if (c.status === 'captured') return `Charged ${dayClock(c.decided_at ?? c.created_at)}${c.collected_cents ? `, ${money(c.collected_cents)} from your deposit hold` : ''}.`;
  return c.answered_at ? 'Your answer is in. Finance decides next and we email you.' : `You can answer until ${dayClock(c.answer_by ?? c.created_at)}`;
}
export const tipAmount = (base: number, pct: number) => Math.round((base * pct) / 100);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "November 24, 2026" from a date or a time (the investor portal's way). */
export function longDate(s: string | null | undefined): string { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? ''); return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : ''; }
export const versionLine = (i: { version: number; updated_on: string }) => `Version ${i.version}, updated ${longDate(i.updated_on)}`;
export function fileSize(n: number | null | undefined): string { return !n ? '' : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`; }
/** Sections of the investor library that have something to show. */
export const shownKinds = <K extends { items: unknown[] }>(kinds: K[] | undefined): K[] => (kinds ?? []).filter((k) => k.items.length > 0);

/** The check-out days a guest may move to: up to two weeks of them, each with the nights it adds. */
export function nextNights(checkOut: string, max: string): Array<[string, string]> {
  return Array.from({ length: 14 }, (_, i): [string, string] => { const d = new Date(Date.parse(`${checkOut}T12:00:00Z`) + (i + 1) * 86_400_000).toISOString().slice(0, 10); return [d, `${day(d).replace(/,.*/, '')} (+${i + 1})`]; }).filter(([d]) => d <= max);
}
export const shiftMonth = (m: string, n: number): string => { const i = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
/** A month as a grid from Sunday: empty places before the first day. */
export function monthDays(m: string): Array<string | null> {
  const y = Number(m.slice(0, 4)), n = Number(m.slice(5, 7)), lead = new Date(Date.UTC(y, n - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, n, 0)).getUTCDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`)];
}
