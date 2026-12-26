import { factLines } from '@almash/kit/supply';
import { clock12, day } from '../../lib/dates.ts';
import { monthName } from '../../lib/clock.ts';
import type { BusinessPage, PageItem } from '../../server/supply.ts';
import { KINDS, placeText, priceText, styleWord } from './words.ts';

// What the page of a local business says (REQ-122), once for the site and the phone app. What we do not know is said so.
type B = BusinessPage;
const months = (iso: string) => monthName(iso.slice(0, 7));
export const itemName = (b: B, i: PageItem): string => (i.title === b.name ? KINDS[i.kind].plural : i.title);

/** The price, and where it comes from. */
export function priceOfItem(b: B, i: PageItem): { price: string; note: string } {
  const price = priceText(i.price_cents, i.price_unit), seen = i.price_seen_at ? day(i.price_seen_at) : '';
  if (!price) return { price: 'Ask for the price', note: b.direct ? 'They have not stated a price here. Send your dates and they answer with it.' : 'We have not seen a price from them. Our team asks for it with your dates.' };
  return { price, note: i.from_site ? `Seen on their own website${seen ? ` on ${seen}` : ''}. They confirm it for your dates.` : `Stated by them${seen ? ` on ${seen}` : ''}. They confirm it for your dates.` };
}
/** The facts of one item: what its owner states wins over what the business's website says of all of them. */
export function itemFacts(b: B, i: PageItem): Array<[string, string]> {
  const own = i.details, all = factLines(b.items.length > 1 ? own : { ...b.facts, ...(own.season || own.year_round ? { season: undefined, year_round: undefined } : {}), ...own });
  return [...(i.capacity ? [['Takes', `Up to ${i.capacity} ${i.capacity === 1 ? 'person' : 'people'}`] as [string, string]] : []), ...(i.capacity ? all.filter(([k]) => k !== 'Largest group') : all)];
}
/** What the calendar can and cannot tell. */
export function calendarWords(b: B, i: PageItem): string {
  const s = i.details.season; return (s ? `Open ${monthChoices()[s.from]![1]} to ${monthChoices()[s.to]![1]} only. ` : '') + freeWords(b, i);
}
function freeWords(b: B, i: PageItem): string {
  if (i.calendar) return `${b.name} keeps this calendar. ${i.taken.length ? '' : 'No day is closed now. '}They confirm your dates when they answer.`;
  return b.claimed ? 'They have more than one of these and do not mark their free days here. Pick your dates and they tell you if they are free.'
    : 'We do not know which days are free. Pick the dates you want, and the answer comes back to you.';
}
/** Who the visitor rents from: only what the business published or did here. Never a person's name, phone, email or street. */
export function hostRows(b: B): Array<[string, string]> {
  return [['Name', b.name], ['What they are', styleWord(b.style)], ['Where', placeText(b.town, b.region)],
    b.from_map ? ['On BOOOK', b.claimed ? `They manage this page${b.claimed_at ? ` since ${months(b.claimed_at)}` : ''}` : `We made this page from public facts in ${months(b.since)}. They do not manage it yet`] : ['On BOOOK', `Listed by them in ${months(b.since)}`],
    ['How they answer', b.answers ? `Usually in about ${b.answers.hours} ${b.answers.hours === 1 ? 'hour' : 'hours'} (their last ${b.answers.n} answers)`
      : b.claimed ? `In their BOOOK account. With no answer in ${b.answer_hours} hours, we ask a similar one nearby`
      : b.direct ? `By email. With no answer in ${b.answer_hours} hours, we ask a similar one nearby` : 'Our team contacts them for you and writes to you']];
}
export const bookingSteps = (b: B): Array<[string, string]> => [
  ['Ask for your dates', 'Pick the days and say who is coming. Asking is free, and nothing is booked or charged.'],
  b.direct ? ['They answer', `You get their yes or no by email. If they cannot do it, or do not answer in ${b.answer_hours} hours, we ask a similar one nearby.`] : ['We ask them for you', 'A person on our team contacts them and writes to you with the answer.'],
  ['We arrange it', 'After a yes our team sends you the price and how to pay. Your name and contact details stay with us.']];
/** The details an owner fills: what the form shows now, and the choices of its lists. A time off the half hour stays in its list. */
export function detailValues(d: PageItem['details'] | undefined): { checkin: string; checkout: string; min: string; season_from: string; season_to: string; rules: string } {
  const season = d?.year_round ? { from: 1, to: 12 } : d?.season;
  return { checkin: d?.checkin ?? '', checkout: d?.checkout ?? '', min: String(d?.min_nights ?? d?.min_hours ?? ''), season_from: String(season?.from ?? ''), season_to: String(season?.to ?? ''), rules: d?.rules ?? '' };
}
const HALF_HOURS = Array.from({ length: 48 }, (_, n) => `${String(Math.floor(n / 2)).padStart(2, '0')}:${n % 2 ? '30' : '00'}`);
export const timeChoices = (now: string): Array<[string, string]> => [['', 'Not stated'], ...[...new Set([...HALF_HOURS, ...(now ? [now] : [])])].sort().map((t) => [t, clock12(t)] as [string, string])];
export const monthChoices = (): Array<[string, string]> => [['', 'Not stated'], ...Array.from({ length: 12 }, (_, n) => [String(n + 1), monthName(`2000-${String(n + 1).padStart(2, '0')}`).split(' ')[0]!] as [string, string])];
export const minWords = (kind: string): string => (kind === 'stay' ? 'Shortest stay in nights (optional)' : 'Shortest booking in hours (optional)');
/** What still makes an owner's page fuller, as the end of "Your page is 71% complete: ". */
const NEED: Record<string, string> = { photos: 'add 3 photos or more', price: 'add a price', description: 'describe it in a few sentences', capacity: 'say how many people it takes', rules: 'add your house rules', about: 'write about yourself or the business' };
export interface Complete { pct: number; missing: string[] }
export const needWord = (key: string, kind: string): string => (key === 'times' ? (kind === 'stay' ? 'add the check-in and check-out times' : 'add the shortest booking or the season') : NEED[key] ?? key);
export const completeWords = (c: Complete, kind: string): string => (c.missing.length ? `Your page is ${c.pct}% complete: ${needWord(c.missing[0]!, kind)}` : 'Your page is complete. Keep the taken days up to date');
/** News of interest for a business: what happened and when, never who. */
export const interestWords = (x: { stage: 'unfinished' | 'look'; at: string }): string => `${x.stage === 'look' ? 'Someone looked at it for a while' : 'Someone started a request and did not send it'}, ${day(x.at.slice(0, 10))}.`;
