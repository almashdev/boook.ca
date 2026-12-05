import 'server-only';
import { lookup } from 'node:dns/promises';
import { cardSetupFromEnv, type CardSetup } from '@almash/kit/payments';
import { parseIcal } from '@/lib/ical';
import { rpc } from '@/lib/db/repo';
import type { Code } from '../../emails/src/templates';
import { env, isProduction } from './env';
import { queueMail } from './mail';
import { queuePush } from './push';
import { logGuestNotice } from './notices';
import { helcimOnly, startHelcim } from './helcim';
import { airwallexOnly, startAirwallex } from './airwallex';

// Stays after the request: offers, payments, deposit holds, reminders and calendar feeds. The database decides every
// rule and hands back what to email; this side talks to the payment provider and renders the branded emails.
export interface MailRow { to: string | null; name: string | null; number: string; listing: string; check_in: string; check_out: string; guests: number; token: string; total: string; booking_id: string;
  check_in_time: string; check_out_time: string; customer_id?: string | null; offer_token?: string; expires_at?: string; message?: string | null; lines?: Array<{ label: string; amount_cents: number }>; deposit?: string; amount?: string; reason?: string | null }
const money = (cents: number) => `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toFixed(2)}`;
type StayCode = Extract<Code, 'stay_offer_sent' | 'stay_agreement_signed' | 'stay_confirmed' | 'payment_receipt' | 'payment_failed' | 'check_in_details' | 'check_in_soon' | 'check_out_due' | 'stay_cancelled_by_us' | 'stay_cancelled_paid' | 'refund_issued' | 'deposit_declined' | 'deposit_released' | 'deposit_charge' | 'late_check_out_notice' | 'late_check_out_fee' | 'guest_id_needed' | 'guest_id_refused' | 'stay_moved'>;

/** One stay email, once per moment (`once`). A failure to queue never undoes what the database already did. */
export async function stayMail(code: StayCode, m: MailRow, once: string, extra: { address?: string | null; accessCode?: string | null; accessNotes?: string | null; amount?: string | null; reason?: string | null } = {}): Promise<void> {
  if (!m.to || m.to.endsWith('@deleted.invalid')) return;
  // reminders follow the guest's notification choices; every other stay email is locked on (booking, money, legal)
  const optional = code === 'check_in_soon' || code === 'check_out_due';
  if (optional && m.customer_id && !(await rpc<boolean>('notify_email_ok', { p_customer: m.customer_id, p_code: code }).catch(() => true))) return;
  const url = code === 'stay_offer_sent' || code === 'stay_agreement_signed' || code === 'payment_failed' ? `/offer/${m.offer_token ?? ''}` : `/account/stays/${m.number}`;
  await queueMail(m.to, code, { name: m.name, number: m.number, listing: m.listing, checkIn: m.check_in, checkOut: m.check_out, guests: m.guests, total: m.total, url,
    amount: extra.amount ?? m.amount ?? null, lines: m.lines?.map((l) => [l.label, money(l.amount_cents)] as [string, string]), expires: m.expires_at ?? null, message: m.message ?? null, deposit: m.deposit ?? null,
    address: extra.address ?? null, accessCode: extra.accessCode ?? null, accessNotes: extra.accessNotes ?? null, time: code === 'check_out_due' || code === 'late_check_out_notice' ? m.check_out_time : m.check_in_time, reason: extra.reason ?? m.reason ?? null }, once)
    .catch(() => console.error(`stay mail ${code} could not be queued`));
  // the same moment in the guest's account (Updates), and texted through the shared line when it is urgent
  const words = NOTICE[code];
  if (words) await logGuestNotice(m.customer_id, code, words[0].replace('{place}', m.listing), words[1].replace('{place}', m.listing).replace('{number}', m.number), url, once);
  // the same moment as a phone alert in the store app (once per moment; off until Firebase is set up)
  const alert = PUSH[code];
  if (alert) await queuePush(m.customer_id, alert[0], alert[1].replace('{place}', m.listing), url, `${code}:${once}`);
}
const PUSH: Partial<Record<StayCode, [string, string]>> = {
  stay_offer_sent: ['Your offer is ready', 'See the price for {place}, sign and pay.'], stay_confirmed: ['Your stay is confirmed', '{place} is yours.'],
  check_in_details: ['Your check-in details are ready', 'Open your stay for the address and how to get in.'], check_out_due: ['Check-out is today', 'Thank you for staying at {place}.'] };
const NOTICE: Partial<Record<StayCode, [string, string]>> = {
  stay_offer_sent: ['Your offer for {place} is ready', 'Read the price and the agreement, then sign and pay on one page.'],
  stay_agreement_signed: ['You signed the agreement for {place}', 'Payment confirms the stay.'],
  stay_confirmed: ['Your stay at {place} is confirmed', 'The address and how to get in arrive before check-in.'],
  payment_receipt: ['We received your payment', 'Your receipt for {number} is in your stay.'],
  payment_failed: ['Your payment did not go through', 'Please try again for {number}. Your dates are held while the offer is open.'],
  check_in_details: ['Your check-in details for {place} are ready', 'Open your stay for the address and how to get in.'],
  check_in_soon: ['Your stay at {place} starts soon', 'Your check-in details are in your stay.'],
  check_out_due: ['Check-out at {place} is today', 'Leave the keys as you found them. Thank you for staying.'],
  stay_cancelled_by_us: ['We had to cancel your stay {number}', 'We are sorry. Everything you paid is refunded. Reply to our email and we will find you another place.'],
  stay_cancelled_paid: ['Your stay {number} is cancelled', 'Any refund the cancellation rule gives is on its way.'],
  refund_issued: ['A refund is on its way', 'Card refunds take 5 to 10 business days to show.'],
  deposit_declined: ['Your card refused the deposit hold', 'Please call or reply to our email so we can try another card before you arrive.'],
  deposit_released: ['Your deposit hold is released', 'Your bank may take a few days to show it.'],
  deposit_charge: ['A charge from your deposit hold', 'We took part of the hold for {number}. The reason is in our email.'],
  late_check_out_notice: ['Check-out time has passed', 'Please leave {place} as soon as you can, or call us if something is wrong.'],
  late_check_out_fee: ['A late check-out fee was added', 'It is taken from your deposit hold for {number}.'],
  guest_id_needed: ['Send your photo ID before check-in', 'Open your stay and add a photo of your ID.'],
  guest_id_refused: ['Please send your ID again', 'We could not accept the ID you sent. The reason is in your stay.'],
  stay_moved: ['Your stay {number} has moved to {place}', 'Same dates, same price. The reason is in our email; reply if the new place does not suit you.'] };
export async function staffNote(notify: Array<{ email: string }> | undefined, title: string, line: string, url: string, once: string): Promise<void> {
  for (const s of notify ?? []) await queueMail(s.email, 'staff_note', { title, line, url }, once).catch(() => console.error('staff note could not be queued'));
}

// ---------------------------------------------------------------- payments
/** The kit's card processor seam decides (owner rule 2026-11-24: Helcim only, nothing on Stripe): PAYMENTS_PROVIDER is
 *  helcim, off or fake, and production defaults to helcim. A processor with a key missing is off, never half configured;
 *  the fake is never used in production. This is the test processor only (payouts, holds and the test page); Helcim's
 *  card window is src/server/helcim.ts (stays and tips; holds on the card kept from the stay). Neither: the offer shows
 *  how to pay by Interac e-Transfer. */
let setup: CardSetup | null | undefined;
export function payments(): CardSetup | null {
  if (setup !== undefined) return setup;
  try {
    const s = cardSetupFromEnv({ PAYMENTS_PROVIDER: env('PAYMENTS_PROVIDER'), STRIPE_WEBHOOK_SECRET: env('STRIPE_WEBHOOK_SECRET'), HELCIM_API_TOKEN: env('HELCIM_API_TOKEN'), HELCIM_VERIFIER_TOKEN: env('HELCIM_VERIFIER_TOKEN'), ALMASH_ENV: isProduction() ? 'production' : 'development' });
    if (s.provider === 'off' && !/Airwallex|Helcim/.test(s.reason ?? '')) console.error(`card payments are off: ${s.reason}`);
    setup = s.provider === 'fake' ? s : null;
  } catch (e) { console.error(`payments are off: ${e instanceof Error ? e.message : 'bad setup'}`); setup = null; }
  return setup;
}
export const payProvider = (): 'fake' | 'helcim' | 'airwallex' | null => (payments() ? 'fake' : helcimOnly() ? 'helcim' : airwallexOnly() ? 'airwallex' : null);
/** The processor that took a payment, to refund, capture or release it there (null: none, or the test one). */
export const adapterFor = (provider: string) => { if (provider === 'helcim') return helcimOnly(); if (provider === 'airwallex') return airwallexOnly(); const p = payments(); return p && p.mode !== 'fake' ? p.adapter : null; };
export const webhookSecret = (): string | null => payments()?.webhookSecret ?? null;

interface Start extends MailRow { paid: boolean; payment_id?: string; amount_cents?: number; booking_token: string }
export async function startPayment(offerToken: string): Promise<{ url: string }> {
  const p = await rpc<Start>('payment_start', { p_token: offerToken });
  if (p.paid) return { url: `/offer/${offerToken}?paid=1` };
  const provider = payProvider();
  // cards off: the offer shows the Interac e-Transfer steps (the stay waits until Finance records the payment)
  if (!provider) return { url: `/offer/${offerToken}?pay=etransfer` };
  const h = provider === 'helcim' ? helcimOnly() : null;
  if (h && p.payment_id && p.amount_cents) {
    try { await startHelcim(h, { payment_id: p.payment_id, amount_cents: p.amount_cents, to: p.to, name: p.name, party: p.customer_id ?? p.booking_id, what: `BOOOK stay ${p.number}` }); }
    catch { throw new Error('provider'); }
    return { url: `/pay/card/${p.payment_id}?offer=${offerToken}` };
  }
  const aw = provider === 'airwallex' ? airwallexOnly() : null;
  if (aw && p.payment_id && p.amount_cents) {
    try { await startAirwallex(aw, { payment_id: p.payment_id, amount_cents: p.amount_cents, to: p.to, name: p.name, party: p.customer_id ?? p.booking_id, what: `BOOOK stay ${p.number}` }); }
    catch { throw new Error('provider'); }
    return { url: `/pay/card/${p.payment_id}?offer=${offerToken}` };
  }
  await rpc('payment_ref_set', { p_payment: p.payment_id, p_ref: `fake_${p.payment_id}`, p_provider: 'fake' });
  return { url: `/pay/test/${p.payment_id}?offer=${offerToken}` };
}

type EventResult = Partial<MailRow> & { seen?: boolean; matched?: boolean; mail?: string; confirmed?: boolean; amount?: string; notify?: Array<{ email: string }>; url?: string };
/** One provider event: paid, failed or dispute. Handled once (the database keeps the event id). */
export async function paymentEvent(e: { event_id: string; type: 'paid' | 'failed' | 'dispute'; payment_id?: string | null; provider_ref?: string | null; payment_intent?: string | null; customer?: string | null }): Promise<EventResult> {
  const r = await rpc<EventResult>('payment_event', { p: e });
  if (r.seen || !r.matched) return r;
  const m = r as MailRow;
  if (r.mail === 'payment_receipt') {
    await stayMail('payment_receipt', m, `pay:${e.event_id}`, { amount: r.amount });
    if (r.confirmed) await stayMail('stay_confirmed', m, `confirmed:${m.booking_id}`, { amount: r.amount });
  } else if (r.mail === 'payment_failed') await stayMail('payment_failed', { ...m, offer_token: m.offer_token ?? (await rpc<{ offer_token: string | null } | null>('my_request', { p_token: m.token }))?.offer_token ?? '' }, `payfail:${e.event_id}`);
  else if (r.mail === 'staff_dispute_opened') await staffNote(r.notify, `Card dispute on ${r.number}`, 'A guest disputed a charge with their bank. Answer it in the payment provider before the deadline.', r.url ?? '/staff/money', `dispute:${e.event_id}`);
  return r;
}

/** After Finance records a refund: send it to the provider when the money came by card there, then record the result. */
export async function sendRefund(r: MailRow & { refund_id: string; provider: string; payment_intent: string | null; amount_cents: number; amount: string; pending: boolean }, note: string | null): Promise<void> {
  if (r.pending) {
    const adapter = adapterFor(r.provider);
    let ok = false, ref: string | null = null;
    if (adapter && r.payment_intent) {
      try { const out = await adapter.refund({ paymentIntentId: r.payment_intent, chargeId: null, amountCents: r.amount_cents, idempotencyKey: `refund:${r.refund_id}`, metadata: { refund_id: r.refund_id } }); ok = out.status === 'succeeded' || out.status === 'pending'; ref = out.id; }
      catch { console.error('a refund was refused by the payment provider'); }
    }
    await rpc('refund_result', { p_refund: r.refund_id, p_ok: ok, p_ref: ref });
    if (!ok) return;
  }
  await stayMail('refund_issued', r, `refund:${r.refund_id}`, { amount: r.amount, reason: note });
}
export async function releaseHold(r: MailRow & { provider: string; payment_intent: string | null; amount: string }): Promise<void> {
  const adapter = adapterFor(r.provider);
  if ((r.provider === 'stripe' || r.provider === 'helcim' || r.provider === 'airwallex') && adapter && r.payment_intent) {
    try { await adapter.cancelIntent(r.payment_intent, `release:${r.payment_intent}`); } catch { console.error('a hold could not be released at the provider; it lapses there by itself'); }
  }
  await stayMail('deposit_released', r, `released:${r.booking_id}`, { amount: r.amount });
}

// ---------------------------------------------------------------- jobs of the minute tick
/** Offers that ended, reminders and check-in details. */
export async function stayMoments(): Promise<{ mails: number }> {
  const r = await rpc<{ mails: Array<MailRow & { mail: 'check_in_details' | 'check_in_soon' | 'check_out_due' }> }>('tick_stays');
  for (const m of r.mails) {
    if (m.mail === 'check_in_details') {
      const d = await rpc<{ address: string | null; access_code: string | null; access_notes: string | null } | null>('checkin_details', { p_booking: m.booking_id });
      if (d) await stayMail('check_in_details', m, `details:${m.booking_id}`, { address: d.address, accessCode: d.access_code, accessNotes: d.access_notes });
    } else await stayMail(m.mail, m, `${m.mail}:${m.booking_id}`);
  }
  return { mails: r.mails.length };
}

/** Damage deposit holds that are due: placed on the card used for the stay. A refusal alerts staff and emails the guest. */
export async function placeDeposits(): Promise<{ due: number; held: number }> {
  const due = await rpc<Array<{ booking_id: string; number: string; amount_cents: number; provider: string; customer: string | null; payment_intent: string | null }>>('deposits_due');
  let held = 0;
  for (const d of due) {
    let ok = false, ref: string | null = null, error: string | null = null;
    if (d.provider === 'fake' && !isProduction()) { ok = true; ref = `fake_hold_${d.booking_id}`; }
    else {
      const adapter = adapterFor(d.provider);
      if (!adapter || !d.payment_intent) error = 'no card on file';
      else try {
        // the card used for the stay, held (never captured here) with the guest away
        const stay = await adapter.retrieveIntent(d.payment_intent);
        if (!stay.paymentMethodId || !(stay.customerId ?? d.customer)) error = 'the card used for the stay was not kept';
        else {
          const hold = await adapter.chargeOffSession({ amountCents: d.amount_cents, customerId: (stay.customerId ?? d.customer)!, paymentMethodId: stay.paymentMethodId, capture: 'manual', description: `Damage deposit hold ${d.number}`,
            metadata: { booking_id: d.booking_id, kind: 'deposit_hold' }, idempotencyKey: `hold:${d.booking_id}:${new Date().toISOString().slice(0, 10)}` });
          ok = hold.status === 'requires_capture'; ref = hold.id; error = ok ? null : hold.lastError ?? `the hold is ${hold.status}`;
        }
      } catch (e) { error = e instanceof Error ? e.message.slice(0, 200) : 'the hold was refused'; }
    }
    const out = await rpc<MailRow & { ok: boolean; mail: string | null; amount: string }>('deposit_result', { p: { booking_id: d.booking_id, ok, ref, amount_cents: d.amount_cents, provider: d.provider, error } });
    if (ok) held++; else await stayMail('deposit_declined', out, `holdfail:${d.booking_id}:${new Date().toISOString().slice(0, 10)}`, { amount: out.amount });
  }
  return { due: due.length, held };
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
    if (out.notify?.length) await staffNote(out.notify, `${out.feed} calendar is not updating`, `The ${out.feed} calendar for ${out.listing} could not be read three times. Nights booked there may not be blocked here.`, out.url ?? '/staff/calendar', `feed:${f.id}:${new Date().toISOString().slice(0, 10)}`);
  }
  return { read: due.length, failed };
}
