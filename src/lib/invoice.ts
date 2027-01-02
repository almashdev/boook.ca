import { day } from './dates.ts';
import { dollars } from './money.ts';

// An invoice and a gift card (0280) in the same words on the site and in the app. Pure, so node --test runs it.
export interface InvoiceView { number: string; kind: 'invoice' | 'gift_card'; to_name: string; company: string | null; lines: Array<{ label: string; amount_cents: number }>; tax_bps: number; tax_cents: number; total_cents: number; paid_cents: number; open_cents: number;
  due_on: string; note: string | null; status: 'sent' | 'paid' | 'void'; said_at: string | null; sent_on: string | null; gift_for: string | null; gift_send_on: string | null;
  /** What the invoice uses of the deposit hold of a stay (0305), and if it was taken from the card already. */
  deposit_cents?: number; deposit_taken?: boolean; stay?: string | null }
export interface GiftTerms { on: boolean; min_cents: number; max_cents: number }

const waits = (v: InvoiceView): boolean => v.status !== 'void' && !!v.deposit_cents && !v.deposit_taken;
export const invoiceTitle = (v: InvoiceView): string => (v.status === 'void' ? 'There is nothing to pay' : v.open_cents > 0 ? `${dollars(v.open_cents, true)} to pay` : waits(v) ? 'Paid from your deposit' : 'Paid. Thank you.');
export function invoiceLead(v: InvoiceView): string {
  const who = `${v.kind === 'gift_card' ? 'Gift card order' : 'Invoice'} ${v.number} for ${v.company ? `${v.to_name}, ${v.company}` : v.to_name}.`;
  if (v.status === 'void') return `${who} We took it back.`;
  const held = waits(v) ? ` We take ${dollars(v.deposit_cents!, true)} from the deposit hold on your card${v.stay ? ` for ${v.stay}` : ''}.` : '';
  if (v.open_cents > 0) return `${who}${held} Please pay ${held ? 'the rest ' : ''}by ${day(v.due_on)}.`;
  if (held) return `${who}${held} There is nothing else to pay.`;
  return v.kind !== 'gift_card' ? who : `${who} The code goes ${v.gift_send_on ? `out on ${day(v.gift_send_on)}` : 'out by email'}${v.gift_for ? ` to ${v.gift_for}` : ''}.`;
}
export const invoiceRows = (v: InvoiceView): Array<[string, string]> => { const dep = v.status === 'void' ? 0 : v.deposit_cents ?? 0, got = v.paid_cents - (v.deposit_taken ? dep : 0); return [...v.lines.map((l): [string, string] => [l.label, dollars(l.amount_cents, true)]),
  ...(v.tax_cents > 0 ? [[`Tax (${v.tax_bps / 100}%)`, dollars(v.tax_cents, true)] as [string, string]] : []), ['Total', dollars(v.total_cents, true)],
  ...(dep > 0 ? [['From your deposit', dollars(dep, true)] as [string, string]] : []), ...(got > 0 ? [['Received', dollars(got, true)] as [string, string]] : []), ...((dep > 0 || got > 0) && v.open_cents > 0 ? [['Left to pay', dollars(v.open_cents, true)] as [string, string]] : [])]; };
/** What the deposit does on an invoice, for the staff list (0305). */
export const depositLine = (v: { deposit: 'wish' | 'held' | 'asked' | 'taken' | null; deposit_cents: number | null; stay: string | null }): string | null => { const c = dollars(v.deposit_cents ?? 0, true);
  return v.deposit === 'wish' ? (v.deposit_cents ? `Uses ${c} of the deposit held for ${v.stay} when you send it` : `No deposit is held for ${v.stay} any more: take the tick away`) : v.deposit === 'held' ? `${c} of the deposit of ${v.stay} waits for you to take it` : v.deposit === 'asked' ? `${c} of the deposit of ${v.stay} was asked of the card. No answer yet? Press it again after two minutes` : v.deposit === 'taken' ? `${c} came from the deposit of ${v.stay}` : null; };
export const SAID = 'Thank you. We look for your e-Transfer and email your receipt when it is in.';

export const GIFT = {
  title: 'BOOOK gift cards', lead: 'Give a stay. The card pays for any stay with BOOOK, in one go or a bit at a time.',
  steps: [['Order it here', 'Pick the amount and write who it is for.'], ['Pay by Interac e-Transfer', 'The next page shows how. Nothing is charged here.'], ['We send the code by email', 'It goes out when your payment is in, or on the day you pick.'], ['Use it on a stay', 'Ask for your dates and sign the offer. Then type the code on the offer page. What is left stays on the card.']] as Array<[string, string]>,
  amount: (t: GiftTerms): string => `Amount (${dollars(t.min_cents)} to ${dollars(t.max_cents)})`,
  button: 'Order the gift card', use: 'Use a gift card', useHint: 'It pays what is open on this stay. What is left stays on the card.'
};
/** What the guest reads after a code worked. */
export const giftUsed = (r: { amount: string; left: string }): string => `${r.amount} was paid with your gift card. ${r.left === '$0.00' ? 'The card is used up.' : `${r.left} is left on it.`}`;
/** Over the list of invoices: how many people a reminder goes to, and what is switched on. */
export const remindNote = (d: { reminders_on: boolean; would_remind: number; gift_on: boolean }): string => { const n = d.would_remind, who = `${n} ${n === 1 ? 'person' : 'people'}`;
  return `Reminders for late invoices are ${d.reminders_on ? `on: ${who} get${n === 1 ? 's' : ''} one next` : `off: ${who} would get one now`}. Gift cards are ${d.gift_on ? 'for sale on the site' : 'not for sale'}. An Admin changes both in Settings.`; };
