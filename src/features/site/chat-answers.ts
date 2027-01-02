// The site chat's quick answers (migration 0143). Fixed words filled with the settings and, on a place's page, that
// place's own facts; no model and nothing guessed: a fact we do not have goes to a person. Pure, so it is unit tested.
import { dollars, unitLabel } from '../../lib/money.ts';
import { clock12 } from '../../lib/dates.ts';
import { saidAlready, type Turn } from '@almash/kit/chat';

export interface ChatFacts {
  checkIn: string; checkOut: string; tiers: Array<{ days_before: number; refund_pct: number }>; feeTiers: Array<{ from: number; to: number | null; pct: number }>;
  place?: { title: string; price_cents: number; price_unit: string; max_guests: number; category: string; is_sample: boolean; check_in_time: string | null; check_out_time: string | null; amenities: string[]; house_rules: string | null; cleaning_fee_cents?: number } | null;
}
/** The chips a visitor can press; each sends its question. */
export const QUICK = ['How much does it cost?', 'What time is check-in?', 'Is there a deposit?', 'Can I cancel?', 'Can I bring a pet?', 'Is there parking?', 'I want to list my property'] as const;
export const ASK_PERSON = 'I would like to talk to a person.';

// these always go to a person: someone to talk to, a problem, money already paid, a stay in progress
const PERSON = /\b(person|human|agent|someone|representative|call me|manager|complain\w*|refund\w*|charged|locked out|(can'?t|cannot|unable to) (get in|enter|open)|not working|broken|broke|leak\w*|emergency|urgent|unsafe|police|lawyer|dispute|my (stay|booking|request|reservation|offer|payment|payout))\b|\bBK-\d+/i;
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const ruleAbout = (rules: string | null, re: RegExp) => rules?.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => x && re.test(x)).join(' ') || null;

export function cancelWords(tiers: ChatFacts['tiers']): string {
  const t = [...tiers].sort((a, b) => b.days_before - a.days_before).filter((x) => x.refund_pct > 0);
  return t.length ? `You get ${list(t.map((x) => `${x.refund_pct === 100 ? 'a full refund' : `${x.refund_pct}% back`} when you cancel ${x.days_before} days or more before check-in`))}. ` : '';
}

type Topic = [RegExp, (f: ChatFacts) => string | null];
const TOPICS: Topic[] = [
  [/\b(pets?|dogs?|cats?|animals?)\b/i, (f) => {
    if (!f.place) return 'It depends on the place. The house rules on each page say if pets are welcome. Tell us the place and your pet and a person on our team checks for you.';
    const rule = ruleAbout(f.place.house_rules, /\b(pets?|dogs?|cats?|animals?)\b/i);
    return rule ? `The house rules of ${f.place.title} say: ${rule}` : f.place.amenities.some((a) => /pet/i.test(a)) ? `Yes, pets are welcome at ${f.place.title}. Tell us about yours in the request.` : null; }],
  [/\b(park|parking|garage)\b/i, (f) => {
    if (!f.place) return 'Places with parking list it under Amenities, and the search on the Book page has a parking filter. If you need a spot, say so in your request.';
    const rule = ruleAbout(f.place.house_rules, /\bpark|garage/i);
    return f.place.amenities.some((a) => /parking|garage/i.test(a)) ? `Yes, ${f.place.title} has parking.${rule ? ` The house rules say: ${rule}` : ''} Tell us about your vehicle in the request.` : rule ? `The house rules of ${f.place.title} say: ${rule}` : null; }],
  [/\b((?<!\b(?:our|my|your|their) )own|owner|list|manage|management|host|landlord)\b.*\b(property|properties|condo|house|home|place|apartment|unit|car|vehicle|boat|airbnb)\b|\b(property|condo|house|apartment|unit|vehicle)\b.*\b(manage|managed|management|list|listed)\b/i, (f) => {
    const one = f.feeTiers.find((t) => t.from === 1), top = f.feeTiers.at(-1);
    return `Yes, we manage properties and vehicles for owners: the listing, pricing, guests, cleaning and upkeep.${one ? ` The fee is ${one.pct}% of the rental income for one listing${top && top !== one ? `, down to ${top.pct}% for ${top.from} or more` : ''}.` : ''} Apply at boook.ca/list-your-property and we get back to you, or leave your question here.`; }],
  // looking for somewhere to stay: only the search knows what is available. A place to charge a car is another question
  [/\b(do you have|have you got|is there|are there|looking for|i need|we need|any)\b[^.?!]{0,40}\b(places?(?! to (?!stay|sleep|rent|book|live)\w)|condos?|apartments?|houses?|homes?|stays?|rooms?)\b[^.?!]{0,40}\b(near|around|close to|in|downtown|for|free|available|with)\b/i, (f) => f.place
    ? `Pick your dates on this page and you see if ${f.place.title} is available, and the total. It takes up to ${f.place.max_guests} guests.`
    : 'Put your area, dates and number of guests in the search on the Book page (boook.ca/book). It shows what is available then, with the price. Tell us here if nothing fits and a person on our team looks for you.'],
  [/\b(cancel\w*|change my mind)\b/i, (f) => `${cancelWords(f.tiers)}The exact terms are in your offer and your stay agreement before you pay. If we have to cancel, you get a full refund.`],
  [/\b(deposit|damage|hold on my card)\b/i, () => 'Yes. A refundable damage deposit is held on your card before the stay. It is a hold, not a charge. After check-out we inspect the place and let the hold go. The amount is in your offer before you pay.'],
  [/\bcheck[\s-]?(in|out)\b|\barriv\w*|\b(what|which) time\b|\bearly|\blate\b/i, (f) => {
    const a = clock12(f.place?.check_in_time ?? f.checkIn), b = clock12(f.place?.check_out_time ?? f.checkOut);
    if (f.place && f.place.category !== 'property') return null;
    return a && b ? `Check-in ${f.place ? `at ${f.place.title} ` : ''}is from ${a} and check-out is by ${b.replace(/\.$/, '')}.${f.place ? '' : ' A few places have their own times, shown on their page.'} To arrive early or leave late, ask in your request.` : null; }],
  [/\b(price|prices|cost|costs|how much|rate|rates|cheap\w*|fees?|tax|taxes)\b/i, (f) => f.place
    ? `${f.place.title} is ${f.place.is_sample ? 'a sample; a place like it is about ' : 'from '}${dollars(f.place.price_cents)} per ${unitLabel(f.place.price_unit)}${f.place.cleaning_fee_cents ? `, plus a cleaning fee of ${dollars(f.place.cleaning_fee_cents)} a stay` : ''}, before taxes. Pick your dates on this page and you see every line and the total. Nothing is charged when you ask.`
    : 'Every place shows its price on the Book page. Pick your dates there and you see the nights, the cleaning fee, the taxes and the total before you ask. Nothing is charged when you send a request.'],
  [/\b(photo id|id check|identification|passport|licen[cs]e)\b/i, () => 'We ask for one photo ID of the guest who booked, before check-in, to keep every home and guest safe. A person on our team checks it, and it is deleted after your stay unless a charge is still open.'],
  [/\bhow (do|can|to)\b.*\b(book|reserve|request)\b|\b(book|reserve) (a|this|the) (stay|place)\b/i, () => 'Open a place, pick your dates and send the request. We reply with an offer that lists every price. Your stay is booked once you accept, sign and pay on one page.'],
];
/** Someone to talk to, a problem or their own stay: no quick answer and no AI. */
export const forPerson = (text: string): boolean => PERSON.test(text);
/** The same answers one topic at a time, for a form or an email (REQ-142): the kit answers only a short message about exactly one of them. */
export const chatFaqs = (f: ChatFacts) => TOPICS.flatMap(([test, say]) => { const said = say(f); return said ? [{ topic: 'answer', test, reply: () => said }] : []; });
/** The quick answer to a message, or null when a person should answer. */
export function chatAnswer(text: string, f: ChatFacts): string | null {
  const t = text.trim().slice(0, 500);
  if (!t || PERSON.test(t)) return null;
  const hits = TOPICS.filter(([re]) => re.test(t));
  // more than two topics in one message, or a long story: a person reads it better
  if (!hits.length || hits.length > 2 || t.length > 280) return null;
  const said = hits.map(([, say]) => say(f));
  return said.includes(null) ? null : said.join('\n\n');
}

/** The conversation as the kit reads it: what the website wrote by itself is stored as `system`. */
export const turnsOf = (messages: ReadonlyArray<{ author: 'guest' | 'staff' | 'system'; body: string }>): Turn[] => messages.map((m) => ({ sender: m.author === 'guest' ? 'visitor' : m.author === 'staff' ? 'staff' : 'ai', body: m.body }));
/** An answer we have just given is no answer: null, and the next step takes the question. */
export const notAgain = (history: Turn[], answer: string): string | null => (saidAlready(history, answer) ? null : answer);
