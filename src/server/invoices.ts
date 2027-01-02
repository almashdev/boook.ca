import 'server-only';
import { eTransferSteps } from '@almash/kit/payments';
import { rpc } from '@/lib/db/repo';
import type { GiftTerms, InvoiceView } from '@/lib/invoice';
import { queueMail } from './mail';
import { settings } from './public';
import { closeCards, payHow, stayMail, type MailRow } from './stays';

// Invoices to anyone, gift cards and a stay paid in parts (0279, 0280). The database holds every rule and amount; money is
// only ever recorded by a person in Finance. This side sends the emails and closes card forms of an older amount.
export type MoneyMail = { name: string; title: string; body: string; url: string; facts?: Array<[string, string]>; note?: string };
type MoneyCode = 'invoice_sent' | 'invoice_receipt' | 'invoice_overdue' | 'invoice_refund' | 'gift_card';
/** The emails the database wrote with the money. Right after a save, and every minute for what is left or has a later day. */
export async function sendMoneyMails(): Promise<{ sent: number; failed: number }> {
  const due = await rpc<Array<{ once: string; to: string; code: MoneyCode; data: MoneyMail }>>('money_mails');
  let failed = 0;
  for (const m of due) {
    try { await queueMail(m.to, m.code, m.data, m.once); await rpc('money_mail_sent', { p_once: m.once }); } catch { failed++; console.error(`money mail ${m.code} could not be queued`); }
  }
  if (failed) throw new Error(`${failed} invoice or gift card emails could not be queued`);
  return { sent: due.length, failed };
}
/** After a save: an email that fails now is sent by the minute tick, and the save stays saved. */
export const moneyMailsNow = async (): Promise<void> => { await sendMoneyMails().catch(() => console.error('invoice emails wait for the next minute')); };

const TOKEN = /^[a-f0-9]{32,80}$/;
/** The page of an invoice: what it is for, and how to pay what is open. */
export async function invoicePage(token: string): Promise<(InvoiceView & { steps: string[] | null; help: string }) | null> {
  const v = TOKEN.test(token) ? await rpc<InvoiceView | null>('invoice_view', { p_token: token }) : null;
  if (!v) return null;
  const s = await settings();
  return { ...v, help: s.contact_email, steps: v.open_cents > 0 ? eTransferSteps({ email: s.etransfer_email, reference: v.number, amountCents: v.open_cents })?.steps ?? null : null };
}
export const invoiceSaidPut = (token: string): Promise<unknown> => rpc('invoice_said', { p_token: token });
export const giftTerms = (): Promise<GiftTerms> => rpc<GiftTerms>('gift_terms').catch(() => ({ on: false, min_cents: 2500, max_cents: 100000 }));
/** Somebody orders a gift card: it is an invoice to pay. The card starts when Finance recorded the money.
 *  It comes through the one door of the public forms (capture.ts), which checks that a person sent it. */
export async function giftOrderPut(p: Record<string, unknown>, key: string | null): Promise<string> {
  const r = await rpc<{ token: string }>('gift_order', { p, p_key: key });
  await moneyMailsNow();
  return r.token;
}
/** A gift card pays what is open on a signed stay. A code that does not work is an answer in words. */
export async function spendGift(token: string, code: string, key: string | null): Promise<{ error: string } | { amount: string; left: string }> {
  const r = await rpc<MailRow & { error?: string; payment_id: string; amount: string; left: string; confirmed?: boolean; replaced?: string[] }>('gift_use', { p_token: token, p_code: code, p_key: key });
  if (r.error) return { error: r.error };
  await closeCards(r.replaced).catch(() => console.error('a card form of an old amount could not be closed; it is asked again before it takes money'));
  await stayMail('payment_receipt', r, `pay:${r.payment_id}`, { amount: r.amount, how: payHow('gift') });
  if (r.confirmed) await stayMail('stay_confirmed', r, `confirmed:${r.booking_id}`);
  return { amount: r.amount, left: r.left };
}
/** After staff change the parts of a stay: card forms of another amount are closed, and a first part that is in confirms the stay. */
export async function planSaved(r: Record<string, unknown>): Promise<void> {
  const m = r as unknown as MailRow & { replaced?: string[]; confirmed?: boolean };
  await closeCards(m.replaced).catch(() => console.error('a card form of an old amount could not be closed; it is asked again before it takes money'));
  if (m.confirmed) await stayMail('stay_confirmed', m, `confirmed:${m.booking_id}`);
}
