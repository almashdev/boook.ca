import { day } from './dates.ts';
import { dollars } from './money.ts';

// A long stay paid in parts (0279): the schedule in the same words on the offer page, the stay, the staff pages and in the app.
export interface PlanPart { n: number; due_on: string; cents: number; open_cents: number; late: boolean }
/** One line a part: when, and the amount with where it stands. */
export const planLines = (plan: readonly PlanPart[] | null | undefined): Array<[string, string]> => (plan ?? []).map((p) => [
  p.n === 1 ? 'When you sign' : `By ${day(p.due_on)}`,
  `${dollars(p.cents, true)}${p.open_cents === 0 ? ', paid' : p.open_cents < p.cents ? `, ${dollars(p.open_cents, true)} left` : ''}${p.late ? ', late' : ''}`]);
/** "Paid" in the email that confirms a stay: what came in so far. The first part confirms it, so never the whole price by itself. */
export const confirmedPaid = (m: { paid_cents?: number | null }, given?: string | null): string | null => (typeof m.paid_cents === 'number' ? dollars(m.paid_cents, true) : given ?? null);
/** Under the stays of an owner's statement: the ones that are not on it yet. */
export const waitingWords = (stays: readonly string[] | null | undefined): string | null => (!stays?.length ? null
  : `Not on a statement yet: ${stays.join('; ')}. The guest pays in parts. ${stays.length === 1 ? 'The stay goes' : 'Each stay goes'} on the next statement once every part is paid.`);
/** Extra nights or times on a stay paid in parts: how they are paid. */
export const LAST_PART = { ask: 'You pay for it with the last part of your stay. Nothing is charged now.', added: 'Added to your stay. You pay for it with the last part.', button: 'Accept' };
/** What is asked now on an offer, and if the stay needs nothing today: all of it is paid, or no part is due yet. */
export const offerMoney = (o: { paid: boolean; signed: boolean; due_cents: number; pay_now_cents: number; pay_due_cents: number; plan: readonly PlanPart[] | null }): { now: number; done: boolean } => ({
  now: o.due_cents > 0 ? o.pay_now_cents : 0, done: o.paid && o.signed && (o.due_cents <= 0 || (!!o.plan && o.pay_due_cents <= 0)) });
/** What the pay card says: the heading and one line, for the amount that is next. */
export function payWords(o: { total_cents: number; due_cents: number; pay_now_cents: number; pay_due_cents: number; paid: boolean; plan: readonly PlanPart[] | null }): { title: string; body: string } {
  const have = o.total_cents - o.due_cents;
  if (!o.plan) return have > 0 ? { title: 'Pay the balance', body: `We have ${dollars(have, true)} of ${dollars(o.total_cents, true)}. This is the rest.` } : { title: 'Pay to confirm', body: 'Your agreement is signed. Pay the total to confirm the stay.' };
  if (!o.paid) return { title: 'Pay the first part to confirm', body: `Your agreement is signed. This part confirms the stay; the rest of ${dollars(o.total_cents, true)} has its own days below.` };
  return o.pay_due_cents > 0 ? { title: 'This part is due', body: `We have ${dollars(have, true)} of ${dollars(o.total_cents, true)}.` } : { title: 'Pay the next part early', body: `Nothing is due today. You can pay the next part now if you like. We have ${dollars(have, true)} of ${dollars(o.total_cents, true)}.` };
}
/** Over the list of open parts on Payments: how many people a reminder goes to, and if it goes at all. */
export const partsNote = (p: { on: boolean; rows: ReadonlyArray<{ booking_id: string }> }): string => { const n = new Set(p.rows.map((x) => x.booking_id)).size;
  return `Late, or due in the next 7 days. Email reminders are ${p.on ? 'on' : 'off'}. ${n} guest${n === 1 ? '' : 's'} on this list ${p.on ? `get${n === 1 ? 's' : ''}` : 'would get'} one before the day and one after it.${p.on ? '' : ' An Admin switches them on in Settings.'}`; };
