import { isoDay } from '@almash/kit/src/time/clock.ts';
import type { AirwallexAdapter, Intent, PaymentsAdapter } from '@almash/kit/payments';

// What the card processor is asked and what it answers, apart from the database and the server's keys, so it is tested
// against a stub of Airwallex (card-money.test.ts): the damage deposit hold, a payment, a dispute and a failed refund.
/** The last day to answer a dispute, as a day in Toronto: midnight in world time is still the evening before here. */
export const dueDay = (at: string | null | undefined): string | null => (!at || !/^\d{4}-\d{2}-\d{2}/.test(at) ? null : at.length > 10 ? isoDay(at) || at.slice(0, 10) : at);
export interface DepositDue { booking_id: string; number: string; amount_cents: number; provider: string; customer: string | null; payment_intent: string | null; try: number }
/** `why: no_card`: there is no kept card to hold on (staff arrange the deposit). `declined`: the card said no (the guest is
 *  told). `retry`: the processor did not answer, so nothing is known yet and nothing is recorded. */
export type HoldResult = { ok: true; ref: string } | { ok: false; why: 'no_card' | 'declined'; error: string } | { retry: string };

type Holder = Pick<PaymentsAdapter, 'retrieveIntent' | 'chargeOffSession'>;
/** An error the processor will answer differently later: no answer, too busy, or signed out. */
export const outage = (e: unknown): boolean => { const s = (e as { status?: unknown } | null)?.status; return typeof s === 'number' ? s >= 500 || s === 401 || s === 429 : e instanceof TypeError || /timeout|abort|network|fetch failed/i.test(String((e as Error | null)?.name) + String((e as Error | null)?.message)); };

export async function holdDeposit(adapter: Holder | null, d: DepositDue): Promise<HoldResult> {
  if (!adapter || !d.payment_intent) return { ok: false, why: 'no_card', error: 'no card on file' };
  try {
    // the card used for the stay, held (never captured here) with the guest away
    const stay = await adapter.retrieveIntent(d.payment_intent);
    const customer = stay.customerId ?? d.customer;
    if (!stay.paymentMethodId || !customer) return { ok: false, why: 'no_card', error: 'the card used for the stay was not kept' };
    let hold = await adapter.chargeOffSession({ amountCents: d.amount_cents, customerId: customer, paymentMethodId: stay.paymentMethodId, capture: 'manual', description: `Damage deposit hold ${d.number}`,
      metadata: { booking_id: d.booking_id, kind: 'deposit_hold' }, idempotencyKey: `hold:${d.booking_id}:${d.try}` });
    // the bank may answer a moment later; a repeated request gives the first answer again, so the hold itself is read
    if (hold.status === 'processing') hold = await adapter.retrieveIntent(hold.id);
    if (hold.status === 'processing') return { retry: 'the bank has not answered about a hold yet' };
    return hold.status === 'requires_capture' ? { ok: true, ref: hold.id } : { ok: false, why: 'declined', error: hold.lastError ?? `the hold is ${hold.status}` };
  } catch (e) {
    const m = e instanceof Error ? e.message.slice(0, 200) : 'the hold was refused';
    return outage(e) ? { retry: m } : { ok: false, why: 'declined', error: m };
  }
}

export interface RefundDue { refund_id: string; payment_intent: string; amount_cents: number }
/** Sends one refund, or finds the one an earlier try already made (its metadata names our refund): never twice. `retry`:
 *  Airwallex did not answer, so nobody may call it refused and send another. */
export async function refundOnce(a: Pick<AirwallexAdapter, 'api' | 'refund'>, r: RefundDue): Promise<{ ok: boolean; ref: string | null } | { retry: string }> {
  try {
    const made = (await a.api.refunds({ payment_intent_id: r.payment_intent, page_size: 100 })).items.find((x) => x.metadata?.refund_id === r.refund_id);
    if (made) return { ok: String(made.status).toUpperCase() !== 'FAILED', ref: made.id };
    const out = await a.refund({ paymentIntentId: r.payment_intent, chargeId: null, amountCents: r.amount_cents, idempotencyKey: `refund:${r.refund_id}`, metadata: { refund_id: r.refund_id } });
    return { ok: out.status !== 'failed', ref: out.id };
  } catch (e) { return outage(e) ? { retry: e instanceof Error ? e.message.slice(0, 200) : 'no answer' } : { ok: false, ref: null }; }
}

/** What Airwallex says about a payment, as the app.payment_event of Stripe's words (paid or failed); null: nothing yet. */
export function paymentEventOf(i: Intent, eventId?: string): { event_id: string; type: 'paid' | 'failed'; payment_id: string | null; provider: 'airwallex'; ours: boolean; provider_ref: string; payment_intent: string; customer: string | null } | null {
  const pid = i.metadata?.payment_id;
  const base = { payment_id: pid && /^[0-9a-f-]{36}$/.test(pid) ? pid : null, provider: 'airwallex' as const, ours: i.metadata?.brand === 'boook', provider_ref: i.id, payment_intent: i.id, customer: i.customerId || null };
  if (i.status === 'succeeded') return { ...base, event_id: eventId ?? `airwallex:${i.id}:paid`, type: 'paid' };
  if (i.lastError) return { ...base, event_id: eventId ?? `airwallex:${i.id}:failed:${Date.now()}`, type: 'failed' };
  return null;
}

/** A dispute or refund notice carries only an id. The object is read again from Airwallex before anything is recorded:
 *  a dispute becomes the payment's dispute (one To do for Finance with its answer date), a failed refund goes back to
 *  Finance. The joint account serves other brands too, so a payment that is not ours matches nothing and is let go. */
export async function airwallexNotice(a: Pick<AirwallexAdapter, 'api'>, other: { name: string; object: Record<string, unknown> }): Promise<{ dispute: { event_id: string; payment_intent: string; due: string | null } } | { refund_failed: string } | null> {
  const id = typeof other.object.id === 'string' ? other.object.id : null, intent = typeof other.object.payment_intent_id === 'string' ? other.object.payment_intent_id : null;
  if (!id || !intent) return null;
  if (other.name.startsWith('payment_dispute.')) {
    const d = (await a.api.disputes({ payment_intent_id: intent, size: 100 })).items.find((x) => x.id === id);
    return d ? { dispute: { event_id: `airwallex:dispute:${d.id}`, payment_intent: intent, due: dueDay(d.due_at) } } : null;
  }
  if (other.name === 'refund.failed') {
    const r = (await a.api.refunds({ payment_intent_id: intent, page_size: 100 })).items.find((x) => x.id === id);
    return r && String(r.status).toUpperCase() === 'FAILED' ? { refund_failed: r.id } : null;
  }
  return null;
}
