import 'server-only';
import { lookup } from 'node:dns/promises';
import { cardSetupFromEnv, type CardSetup } from '@almash/kit/payments';
import { parseIcal } from '@/lib/ical';
import { rpc } from '@/lib/db/repo';
import type { Code, StayMail } from '../../emails/src/templates';
import { env, isProduction } from './env';
import { queueMail, renderMail } from './mail';
import { queuePush } from './push';
import { logGuestNotice } from './notices';
import { airwallexOnly, paymentEventOf, startAirwallex } from './airwallex';
import { confirmedPaid } from '@/lib/pay-plan';
import { holdDeposit, refundOnce, type DepositDue } from '@/lib/card-money';

// Stays after the request: offers, payments, deposit holds, reminders and calendar feeds. The database decides every
// rule and hands back what to email; this side talks to the payment provider and renders the branded emails.
export interface MailRow { to: string | null; name: string | null; number: string; listing: string; check_in: string; check_out: string; guests: number; token: string; total: string; booking_id: string;
  check_in_time: string; check_out_time: string; customer_id?: string | null; offer_token?: string; held?: boolean; answer_by?: string | null; expires_at?: string; message?: string | null; lines?: Array<{ label: string; amount_cents: number }>; deposit?: string; amount?: string; /** all that came in for the stay so far */ paid_cents?: number; credit?: string | null; reason?: string | null }
const money = (cents: number) => `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toFixed(2)}`;
type StayCode = Extract<Code, 'stay_offer_sent' | 'stay_agreement_signed' | 'stay_confirmed' | 'payment_receipt' | 'payment_failed' | 'check_in_details' | 'check_in_soon' | 'check_out_due' | 'stay_cancelled_by_us' | 'stay_cancelled_paid' | 'refund_issued' | 'deposit_declined' | 'deposit_released' | 'deposit_charge' | 'late_check_out_notice' | 'late_check_out_fee' | 'payment_reminder' | 'balance_overdue' | 'stay_offer_reminder' | 'guest_id_needed' | 'guest_id_refused' | 'stay_moved' | 'stay_price_changed'>;

/** How a payment came in, in the words of a receipt. */
export const payHow = (method: unknown): string => (method === 'etransfer' ? 'Interac e-Transfer' : method === 'cash' ? 'Cash' : method === 'card' ? 'Card, at our terminal' : method === 'gift' ? 'Gift card' : 'Another way, recorded by our team');

type Extra = { address?: string | null; accessCode?: string | null; accessNotes?: string | null; amount?: string | null; reason?: string | null; /** how the money came in, on a receipt */ how?: string };
/** What a stay email says, from the row the database handed back. */
function stayData(code: StayCode, m: MailRow, url: string, extra: Extra): StayMail {
  return { name: m.name, number: m.number, listing: m.listing, checkIn: m.check_in, checkOut: m.check_out, guests: m.guests, total: m.total, url,
    amount: code === 'stay_confirmed' ? confirmedPaid(m, extra.amount ?? m.amount) : extra.amount ?? m.amount ?? null, lines: m.lines?.map((l) => [l.label, money(l.amount_cents)] as [string, string]), expires: m.expires_at ?? null, message: m.message ?? null, deposit: m.deposit ?? null, credit: m.credit ?? null,
    address: extra.address ?? null, accessCode: extra.accessCode ?? null, accessNotes: extra.accessNotes ?? null, time: code === 'check_out_due' || code === 'late_check_out_notice' ? m.check_out_time : m.check_in_time, reason: extra.reason ?? m.reason ?? null, how: extra.how ?? null, inTime: m.check_in_time, outTime: m.check_out_time, held: m.held, answerBy: m.answer_by ?? null };
}
/** The offer email as the guest would get it, for Preview. It is rendered and nothing is queued. */
export const offerMail = (m: MailRow) => renderMail('stay_offer_sent', stayData('stay_offer_sent', m, '/offer/', {}));

/** One stay email, once per moment (`once`). A failure to queue never undoes what the database already did. */
export async function stayMail(code: StayCode, m: MailRow, once: string, extra: Extra = {}): Promise<void> {
  if (!m.to || m.to.endsWith('@deleted.invalid')) return;
  // reminders follow the guest's notification choices; every other stay email is locked on (booking, money, legal)
  const optional = code === 'check_in_soon' || code === 'check_out_due' || code === 'stay_offer_reminder';
  if (optional && m.customer_id && !(await rpc<boolean>('notify_email_ok', { p_customer: m.customer_id, p_code: code }).catch(() => true))) return;
  const url = code === 'stay_offer_sent' || code === 'stay_offer_reminder' || code === 'stay_agreement_signed' || code === 'payment_failed' || code === 'balance_overdue' || (code === 'stay_price_changed' && m.offer_token) ? `/offer/${m.offer_token ?? ''}` : `/account/stays/${m.number}${code === 'deposit_declined' ? '#deposit' : code === 'late_check_out_fee' ? '#charges' : code === 'guest_id_refused' || code === 'guest_id_needed' ? '#guest-id' : ''}`;
  await queueMail(m.to, code, stayData(code, m, url, extra), once)
    .catch(() => console.error(`stay mail ${code} could not be queued`));
  // the same moment in the guest's account (Updates), and texted through the shared line when it is urgent
  const words = NOTICE[code];
  if (words) await logGuestNotice(m.customer_id, code, words[0].replace('{place}', m.listing).replace('{number}', m.number), words[1].replace('{place}', m.listing).replace('{number}', m.number), url, once);
  // the same moment as a phone alert in the store app (once per moment; off until Firebase is set up)
  const alert = PUSH[code];
  if (alert) await queuePush(m.customer_id, alert[0], alert[1].replace('{place}', m.listing), url, `${code}:${once}`);
}
const PUSH: Partial<Record<StayCode, [string, string]>> = {
  stay_offer_sent: ['Your offer is ready', 'See the price for {place}, sign and pay.'], stay_confirmed: ['Your stay is confirmed', '{place} is yours.'],
  payment_reminder: ['Pay to confirm your stay', 'The payment for {place} is the last step.'], balance_overdue: ['A balance is open on your stay', 'Open your stay at {place} to pay it.'], stay_price_changed: ['The price of your stay changed', 'See what changed at {place} and what is left to pay.'],
  check_in_details: ['Your check-in details are ready', 'Open your stay for the address and how to get in.'], check_out_due: ['Check-out is today', 'Thank you for staying at {place}.'],
  deposit_declined: ['Your card refused the deposit hold', 'Use another card for {place} on your stay page.'], guest_id_refused: ['Please send your ID again', 'What to change is on your stay page.'] };
const NOTICE: Partial<Record<StayCode, [string, string]>> = {
  stay_offer_sent: ['Your offer for {place} is ready', 'Read the price and the agreement, then sign and pay on one page.'],
  stay_offer_reminder: ['Your offer for {place} ends soon', 'Sign and pay before it ends to keep your dates and your price.'],
  stay_agreement_signed: ['You signed the agreement for {place}', 'Payment confirms the stay.'],
  stay_confirmed: ['Your stay at {place} is confirmed', 'The address and how to get in arrive before check-in.'],
  payment_receipt: ['We received your payment', 'Your receipt for {number} is in your stay.'],
  payment_reminder: ['Pay to confirm your stay at {place}', 'You signed the agreement. The payment for {number} is the last step.'],
  balance_overdue: ['A balance is open on your stay {number}', 'Open your stay to see the amount and pay it.'],
  stay_price_changed: ['The price of your stay {number} changed', 'Open your stay to see what changed and what is left to pay.'],
  payment_failed: ['Your payment did not go through', 'Please try again for {number}. Your dates are held while the offer is open.'],
  check_in_details: ['Your check-in details for {place} are ready', 'Open your stay for the address and how to get in.'],
  check_in_soon: ['Your stay at {place} starts soon', 'Your check-in details are in your stay.'],
  check_out_due: ['Check-out at {place} is today', 'Leave the keys as you found them. Thank you for staying.'],
  stay_cancelled_by_us: ['We had to cancel your stay {number}', 'We are sorry. Everything you paid is refunded. Reply to our email and we will find you another place.'],
  stay_cancelled_paid: ['Your stay {number} is cancelled', 'Any refund the cancellation rule gives is on its way.'],
  refund_issued: ['A refund is on its way', 'Card refunds take 5 to 10 business days to show.'],
  deposit_declined: ['Your card refused the deposit hold', 'Hold it again or use another card on your stay page. It takes a minute, and nothing is charged.'],
  deposit_released: ['Your deposit hold is released', 'Your bank may take a few days to show it.'],
  deposit_charge: ['A charge from your deposit hold', 'We took part of the hold for {number}. The reason is in our email.'],
  late_check_out_notice: ['Check-out time has passed', 'Please leave {place} as soon as you can, or call us if something is wrong.'],
  guest_id_needed: ['Send your photo ID before check-in', 'Open your stay and add a photo of your ID.'],
  guest_id_refused: ['Please send your ID again', 'We could not accept the ID you sent. The reason is in your stay.'],
  stay_moved: ['Your stay {number} has moved to {place}', 'Same dates, same price. The reason is in our email; reply if the new place does not suit you.'] };
export async function staffNote(notify: Array<{ email: string }> | undefined, title: string, line: string, url: string, once: string): Promise<void> {
  for (const s of notify ?? []) await queueMail(s.email, 'staff_note', { title, line, url }, once).catch(() => console.error('staff note could not be queued'));
}

// ---------------------------------------------------------------- payments
/** The kit's card processor seam decides (REQ-064: Airwallex only, nothing on Stripe or Helcim): PAYMENTS_PROVIDER is
 *  airwallex, off or fake, and production defaults to airwallex. A processor with a key missing is off, never half
 *  configured; the fake is never used in production. This is the test processor only (payouts, holds and the test page);
 *  Airwallex's card form is src/server/airwallex.ts (stays and tips; holds on the card kept from the stay). Neither: the offer shows
 *  how to pay by Interac e-Transfer. */
let setup: CardSetup | null | undefined;
export function payments(): CardSetup | null {
  if (setup !== undefined) return setup;
  try {
    const s = cardSetupFromEnv({ PAYMENTS_PROVIDER: env('PAYMENTS_PROVIDER'), STRIPE_WEBHOOK_SECRET: env('STRIPE_WEBHOOK_SECRET'), ALMASH_ENV: isProduction() ? 'production' : 'development' });
    if (s.provider === 'off' && !/Airwallex/.test(s.reason ?? '')) console.error(`card payments are off: ${s.reason}`);
    setup = s.provider === 'fake' ? s : null;
  } catch (e) { console.error(`payments are off: ${e instanceof Error ? e.message : 'bad setup'}`); setup = null; }
  return setup;
}
export const payProvider = (): 'fake' | 'airwallex' | null => (payments() ? 'fake' : airwallexOnly() ? 'airwallex' : null);
/** The processor that took a payment, to refund, capture or release it there (null: none, or the test one). */
export const adapterFor = (provider: string) => { if (provider === 'airwallex') return airwallexOnly(); const p = payments(); return p && p.mode !== 'fake' ? p.adapter : null; };
export const webhookSecret = (): string | null => payments()?.webhookSecret ?? null;

interface Start extends MailRow { paid: boolean; confirmed?: boolean; payment_id?: string; amount_cents?: number; replaced?: string[]; booking_token: string }
export async function startPayment(offerToken: string): Promise<{ url: string }> {
  const p = await rpc<Start>('payment_start', { p_token: offerToken });
  if (p.confirmed) await stayMail('stay_confirmed', p, `confirmed:${p.booking_id}`, { amount: '$0.00' });   // nothing was owed: the stay goes on
  if (p.paid) return { url: `/offer/${offerToken}?paid=1` };
  const provider = payProvider();
  // cards off: the offer shows the Interac e-Transfer steps (the stay waits until Finance records the payment)
  if (!provider) return { url: `/offer/${offerToken}?pay=etransfer` };
  const aw = provider === 'airwallex' ? airwallexOnly() : null;
  if (aw && p.payment_id && p.amount_cents) {
    // a card form of an older amount is closed first; one that was paid or is on its way comes before any new one
    let old: Awaited<ReturnType<typeof closeCards>>;
    try { old = await closeCards(p.replaced); } catch { throw new Error('provider'); }
    if (old === 'paid') return startPayment(offerToken);
    if (old === 'checking') return { url: `/offer/${offerToken}?paid=1` };
    try { await startAirwallex(aw, { payment_id: p.payment_id, amount_cents: p.amount_cents, to: p.to, name: p.name, party: p.customer_id ?? p.booking_id, reference: p.number, what: `BOOOK stay ${p.number}` }); }
    catch { throw new Error('provider'); }
    return { url: `/pay/card/${p.payment_id}?offer=${offerToken}` };
  }
  await rpc('payment_ref_set', { p_payment: p.payment_id, p_ref: `fake_${p.payment_id}`, p_provider: 'fake' });
  return { url: `/pay/test/${p.payment_id}?offer=${offerToken}` };
}

/** Closes card forms that ask for an amount nobody owes any more. A payment that went through meanwhile is recorded ('paid');
 *  one the bank is still working on stays ('checking'). Safe to call again: a closed form is skipped. */
export async function closeCards(refs: string[] | undefined): Promise<'clear' | 'paid' | 'checking'> {
  const aw = refs?.length ? airwallexOnly() : null;
  let out: 'clear' | 'paid' | 'checking' = 'clear';
  for (const ref of aw ? refs! : []) {
    let i = await aw!.retrieveIntent(ref);
    if (i.status === 'canceled') continue;
    if (!['succeeded', 'processing', 'requires_capture'].includes(i.status)) {
      try { await aw!.cancelIntent(ref, `replaced:${ref}`); continue; } catch (e) { i = await aw!.retrieveIntent(ref); if (i.status === 'canceled') continue; if (!['succeeded', 'processing', 'requires_capture'].includes(i.status)) throw e; }
    }
    const e = paymentEventOf(i);
    if (i.status === 'succeeded' && e) { const r = await paymentEvent(e); out = r.matched ? 'paid' : 'checking'; } else if (out === 'clear') out = 'checking';
  }
  return out;
}
/** After staff change a price: card forms of the old amount are closed, and the guest gets one email unless staff said not to. */
export async function priceSaved(r: Record<string, unknown>): Promise<void> {
  const m = r as unknown as MailRow & { mail?: string; offer_id?: string; replaced?: string[]; confirmed?: boolean; told?: boolean };
  await closeCards(m.replaced).catch(() => console.error('a card form of an old price could not be closed; it is asked again before it takes money'));
  if (m.mail === 'stay_offer_sent') await stayMail('stay_offer_sent', m, `offer:${m.offer_id}`);
  else if (m.mail === 'stay_price_changed') await stayMail('stay_price_changed', m, `price:${m.booking_id}:${Date.now()}`);
  if (m.confirmed && m.told) await stayMail('stay_confirmed', m, `confirmed:${m.booking_id}`);
}

type EventResult = Partial<MailRow> & { seen?: boolean; matched?: boolean; mail?: string; confirmed?: boolean; amount?: string; notify?: Array<{ email: string }>; url?: string };
/** One provider event: paid, failed or dispute. Handled once (the database keeps the event id). */
export async function paymentEvent(e: { event_id: string; type: 'paid' | 'failed' | 'dispute'; payment_id?: string | null; provider?: string; provider_ref?: string | null; payment_intent?: string | null; customer?: string | null; due?: string | null; ours?: boolean }): Promise<EventResult> {
  const r = await rpc<EventResult>('payment_event', { p: e });
  if (r.seen || !r.matched) return r;
  const m = r as MailRow;
  if (r.mail === 'payment_receipt') {
    await stayMail('payment_receipt', m, `pay:${e.event_id}`, { amount: r.amount, how: 'Card, on our site' });
    if (r.confirmed) await stayMail('stay_confirmed', m, `confirmed:${m.booking_id}`, { amount: r.amount });
  } else if (r.mail === 'payment_failed') await stayMail('payment_failed', { ...m, offer_token: m.offer_token ?? (await rpc<{ offer_token: string | null } | null>('my_request', { p_token: m.token }))?.offer_token ?? '' }, `payfail:${e.event_id}`);
  else if (r.mail === 'staff_dispute_opened') await staffNote(r.notify, `Card dispute on ${r.number}`, 'A guest disputed a charge with their bank. Answer it in the payment provider before the deadline.', r.url ?? '/staff/money', `dispute:${e.event_id}`);
  return r;
}

/** After Finance records a refund: send it to the provider when the money came by card there, then record the result. With no
 *  answer from the provider the refund stays waiting (false) and sendOpenRefunds asks again: it is never sent twice. */
export async function sendRefund(r: MailRow & { refund_id: string; provider: string; payment_intent: string | null; amount_cents: number; amount: string; pending: boolean }, note: string | null): Promise<boolean> {
  if (r.pending) {
    const a = r.provider === 'airwallex' ? airwallexOnly() : null;   // Airwallex is the only live processor
    const out = a && r.payment_intent ? await refundOnce(a, { refund_id: r.refund_id, payment_intent: r.payment_intent, amount_cents: r.amount_cents }) : { ok: false, ref: null };
    if ('retry' in out) { console.error('the payment provider did not answer about a refund; it is asked again'); return false; }
    await rpc('refund_result', { p_refund: r.refund_id, p_ok: out.ok, p_ref: out.ref });
    if (!out.ok) return true;
  }
  await stayMail('refund_issued', r, `refund:${r.refund_id}`, { amount: r.amount, reason: note });
  return true;
}
/** The tick: refunds that never got an answer. The staff note stays out of the email here: it may be meant for an Admin. */
export async function sendOpenRefunds(): Promise<{ due: number }> {
  const due = await rpc<Array<Parameters<typeof sendRefund>[0]>>('refunds_open');
  let waiting = 0;
  for (const r of due) if (!(await sendRefund(r, null))) waiting++;
  if (waiting) throw new Error(`refunds: ${waiting} without an answer from the provider`);   // three in a row alert an Admin
  return { due: due.length };
}
/** Lets a hold go at the card processor. With no answer it is written down, and the deposits job asks again (retryDrops). */
export async function dropHold(provider: string, ref: string | null | undefined): Promise<void> {
  const adapter = adapterFor(provider);
  if (!adapter || !ref) return;
  try { await adapter.cancelIntent(ref, `release:${ref}`); } catch {
    console.error('a hold could not be let go at the card processor; it is asked again');
    await rpc('hold_drops', { p: { ref, provider } });
  }
}
export async function retryDrops(): Promise<{ dropped: number }> {
  let dropped = 0;
  for (const d of await rpc<Array<{ ref: string; provider: string }>>('hold_drops', { p: {} })) {
    const adapter = adapterFor(d.provider);
    if (!adapter) continue;
    // a cancel that is refused because the hold is gone already is an answer too, so its state is read
    const gone = await adapter.cancelIntent(d.ref, `release:${d.ref}:again`).then(() => true, () => adapter.retrieveIntent(d.ref).then((i) => i.status === 'canceled' || i.status === 'succeeded', () => false));
    if (gone) { await rpc('hold_drops', { p: { ref: d.ref, done: true } }); dropped++; }
  }
  return { dropped };
}
export async function releaseHold(r: MailRow & { provider: string; payment_intent: string | null; amount: string }): Promise<void> {
  await dropHold(r.provider, r.payment_intent);
  await stayMail('deposit_released', r, `released:${r.booking_id}`, { amount: r.amount });
}

// ---------------------------------------------------------------- jobs of the minute tick
/** Offers that ended, reminders and check-in details. */
export async function stayMoments(): Promise<{ mails: number }> {
  const r = await rpc<{ mails: Array<MailRow & { offer_id?: string; mail: 'check_in_details' | 'check_in_soon' | 'check_out_due' | 'payment_reminder' | 'balance_overdue' | 'stay_offer_reminder'; step?: string }> }>('tick_stays');
  for (const m of r.mails) {
    if (m.mail === 'check_in_details') {
      const d = await rpc<{ address: string | null; access_code: string | null; access_notes: string | null } | null>('checkin_details', { p_booking: m.booking_id });
      if (d) await stayMail('check_in_details', m, `details:${m.booking_id}`, { address: d.address, accessCode: d.access_code, accessNotes: d.access_notes });
    } else await stayMail(m.mail, m, `${m.mail}:${m.offer_id ?? m.booking_id}${m.step ? `:${m.step}` : ''}`);
  }
  return { mails: r.mails.length };
}

/** One hold on the card of the stay, and what the database makes of the answer. The job and the guest's own button use it under
 *  the same key, so both at once are one hold. The refusal email goes out once a stay, whoever asked. */
export async function placeHold(d: DepositDue): Promise<'held' | 'refused' | { retry: string }> {
  const adapter = adapterFor(d.provider);
  const h = d.provider === 'fake' && !isProduction() ? { ok: true as const, ref: `fake_hold_${d.booking_id}_${d.try}` } : await holdDeposit(adapter, d);
  if ('retry' in h) return h;
  const out = await rpc<MailRow & { ok: boolean; mail: string | null; amount: string; extra?: boolean }>('deposit_result', { p: { booking_id: d.booking_id, ok: h.ok, ref: h.ok ? h.ref : null, amount_cents: d.amount_cents, provider: d.provider, error: h.ok ? null : h.error, why: h.ok ? null : h.why } });
  if (!h.ok) { if (out.mail) await stayMail('deposit_declined', out, `holdfail:${d.booking_id}`, { amount: out.amount }); return 'refused'; }
  // the guest used another card at the same moment: this hold is one too many
  if (out.extra) await dropHold(d.provider, h.ref);
  return 'held';
}

/** Damage deposit holds that are due: placed on the card used for the stay. A refusal alerts staff and emails the guest;
 *  a stay with no card to hold on gives staff a To do before check-in (once). An outage at the processor records nothing:
 *  the same hold is asked for again at the next run, under the same key, so it is never placed twice. */
export async function placeDeposits(): Promise<{ due: number; held: number; no_card: number }> {
  const due = await rpc<DepositDue[]>('deposits_due');
  let held = 0, outage: string | null = null;
  for (const d of due) {
    const h = await placeHold(d);
    if (h === 'held') held++; else if (h !== 'refused') outage = h.retry;
  }
  const no_card = await rpc<number>('deposits_no_card');
  if (outage) throw new Error(`deposit holds: ${outage}`);      // the job is marked failed; three in a row alert an Admin
  return { due: due.length, held, no_card };
}

/** A feed address is typed by staff and fetched by the server, so it must point at the public internet: https only,
 *  never an address on this machine or the private network. */
async function publicHost(u: URL): Promise<boolean> {
  if (env('APP_ENV') === 'test' && u.hostname === 'localhost') return true;
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
  try {
    const all = await lookup(u.hostname, { all: true });
    return all.length > 0 && all.every(({ address: a, family }) => (family === 4
      ? !/^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|22[4-9]\.|2[3-5]\d\.)/.test(a)
      : !/^(::1?$|f[cd]|fe[89ab]|::ffff:)/i.test(a)));
  } catch { return false; }
}

/** Listing site calendars: read each feed, block its nights. Only https, 2 MB at most, 8 seconds. A page that is not a
 *  calendar is a failure (a sign-in page must never read as "no bookings"). */
export async function syncFeeds(fetcher: typeof fetch = fetch): Promise<{ read: number; failed: number }> {
  const due = await rpc<Array<{ id: string; url: string }>>('feeds_due', { p_limit: 10 });
  let failed = 0;
  for (const f of due) {
    let p: Record<string, unknown>;
    try {
      const u = new URL(f.url);
      if (!(await publicHost(u))) throw new Error('the address is not a public https address');
      if (env('APP_ENV') === 'test' && u.hostname === 'localhost') u.protocol = 'http:';   // the test run's own feed server
      const r = await fetcher(u, { signal: AbortSignal.timeout(8000), redirect: 'error', headers: { accept: 'text/calendar, text/plain' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const text = await r.text();
      if (text.length > 2_000_000) throw new Error('too large');
      p = { id: f.id, ok: true, events: parseIcal(text) };
    } catch (e) { p = { id: f.id, ok: false, error: e instanceof Error ? e.message.slice(0, 200) : 'failed' }; failed++; }
    const out = await rpc<{ notify?: Array<{ email: string }>; feed?: string; listing?: string; url?: string; fails?: number }>('feed_result', { p });
    if (out.notify?.length) await staffNote(out.notify, `${out.feed} calendar is not updating`, `The ${out.feed} calendar for ${out.listing} could not be read several times in a row. Nights booked there may not be blocked here, so new instant bookings wait as requests until it reads again.`, out.url ?? '/staff/calendar', `feed:${f.id}:${new Date().toISOString().slice(0, 10)}`);
  }
  return { read: due.length, failed };
}
