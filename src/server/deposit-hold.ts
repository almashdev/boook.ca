import 'server-only';
import type { Intent } from '@almash/kit/payments';
import type { DepositDue } from '@/lib/card-money';
import { rpc } from '@/lib/db/repo';
import { airwallexFor, airwallexOnly, startAirwallex } from './airwallex';
import { payProvider, placeHold, type MailRow } from './stays';

// The guest places the damage deposit hold themselves (REQ-112): the same card again in one press, or another card on the
// card page. The database says if a hold is still needed and which one counts; a second one goes back to the card.

/** What the guest's button did: the hold is there, the card refused it, or the card page to open. */
export async function guestHold(session: string, number: string, how: 'same' | 'other'): Promise<{ done: true } | { refused: true } | { url: string }> {
  const provider = payProvider(), me = { p_session: session, p_number: number, p_how: how };
  if (how === 'same') {
    const d = await rpc<DepositDue | { nothing: true }>('account_hold', me);
    if ('nothing' in d) return { done: true };
    const h = await placeHold(d);
    if (typeof h !== 'string') throw new Error('provider');
    return h === 'held' ? { done: true } : { refused: true };
  }
  if (!provider) throw new Error('not-open');
  const r = await rpc<(MailRow & { payment_id: string; amount_cents: number }) | { nothing: true }>('account_hold', me);
  if ('nothing' in r) return { done: true };
  const back = `back=${encodeURIComponent(`/account/stays/${number}`)}&hold=1`;
  const aw = provider === 'airwallex' ? airwallexOnly() : null;
  if (aw) {
    await startAirwallex(aw, { payment_id: r.payment_id, amount_cents: r.amount_cents, to: r.to, name: r.name, party: r.customer_id ?? r.booking_id, reference: r.number, what: `BOOOK deposit hold ${r.number}`, hold: true });
    return { url: `/pay/card/${r.payment_id}?${back}` };
  }
  await rpc('payment_ref_set', { p_payment: r.payment_id, p_ref: `fake_${r.payment_id}`, p_provider: 'fake' });
  return { url: `/pay/test/${r.payment_id}?${back}` };
}

/** Airwallex holds the money: recorded once, whoever says it first (the guest's page, the webhook or the job). True: the
 *  stay has its hold. A hold nobody needs any more is let go at once. */
export async function settleHold(i: Intent): Promise<boolean> {
  if (i.status !== 'requires_capture' || !i.metadata?.payment_id) return false;
  const r = await rpc<{ ok: boolean; extra?: boolean }>('hold_settle', { p: { payment_id: i.metadata.payment_id, ok: true, ref: i.id, provider: 'airwallex', customer: i.customerId || null } });
  if (r.extra) await airwallexOnly()?.cancelIntent(i.id, `release:${i.id}`).catch(() => console.error('a hold nobody needs could not be let go; it lapses by itself'));
  return r.ok;
}
/** The test processor's answer for a payment that is a deposit hold (null: it is another payment). */
export async function fakeHold(paymentId: string, refused: boolean): Promise<boolean | null> {
  if (!(await rpc<boolean>('payment_is_hold', { p_payment: paymentId }))) return null;
  if (!refused) await rpc('hold_settle', { p: { payment_id: paymentId, ok: true, ref: `fake_pi_${paymentId}`, provider: 'fake', customer: 'fake_cus' } });
  return !refused;
}

/** Card pages nobody came back from: a hold the bank placed is recorded, and one left open for an hour is closed. */
export async function sweepHolds(): Promise<{ swept: number }> {
  const open = await rpc<Array<{ payment_id: string; ref: string | null; provider: string; old: boolean }>>('holds_open'), aw = airwallexOnly();
  let swept = 0;
  for (const h of open) {
    try {
      const i = h.ref && h.provider === 'airwallex' && aw ? await airwallexFor(aw, h.payment_id) : null;
      if (i?.status === 'requires_capture') { await settleHold(i); swept++; continue; }
      if (!h.old || i?.status === 'processing' || (h.ref && h.provider === 'airwallex' && !i)) continue;
      if (i && aw && i.status !== 'canceled') await aw.cancelIntent(i.id, `release:${i.id}`);
      await rpc('hold_settle', { p: { payment_id: h.payment_id, ok: false } }); swept++;
    } catch { console.error(`the deposit card page ${h.payment_id} could not be read; it is asked again`); }
  }
  return { swept };
}
