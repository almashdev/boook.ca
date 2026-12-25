import 'server-only';
import { airwallexAdapter, airwallexApi, cardRefusedAlert, cardSetupFromEnv, cardTroubleAlert, type AirwallexAdapter, type CardSetup, type Intent } from '@almash/kit/payments';
import { rpc } from '@/lib/db/repo';
import { env, isProduction } from './env';

// Card payments on Airwallex (REQ-064, owner: cards run on Airwallex, one joint Almash account).
// Airwallex is on only with AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY (AIRWALLEX_WEBHOOK_SECRET for the webhook);
// with one missing cards are off and the offer shows the Interac e-Transfer steps. Each pending app.payment (a stay or a
// tip) has one Airwallex payment (request key pay:<payment id>); its id is the payment's provider_ref (payment_ref_get).
// Airwallex's answer runs through app.payment_event as Stripe's did. Payouts stay manual: this module never pays anyone out.
const g = globalThis as unknown as { __boookAirwallex?: CardSetup | null };

/** A card form that did not open for the guest: an urgent alert and a To do for the Admins and Finance, one for each payment. */
const refused = cardRefusedAlert(() => ({ rpc }), { url: () => '/staff/requests?status=accepted' });

/** The Airwallex adapter, only when Airwallex is the card processor with its keys (else null: cards off). */
export function airwallexOnly(): AirwallexAdapter | null {
  if (g.__boookAirwallex === undefined) {
    try {
      const s = cardSetupFromEnv({ PAYMENTS_PROVIDER: env('PAYMENTS_PROVIDER'), AIRWALLEX_CLIENT_ID: env('AIRWALLEX_CLIENT_ID'), AIRWALLEX_API_KEY: env('AIRWALLEX_API_KEY'),
        AIRWALLEX_WEBHOOK_SECRET: env('AIRWALLEX_WEBHOOK_SECRET'), AIRWALLEX_ENV: env('AIRWALLEX_ENV'), ALMASH_ENV: isProduction() ? 'production' : 'development' },
      (c) => airwallexAdapter(airwallexApi(c), { env: c.env, descriptor: 'BOOOK', brand: 'BOOOK', customerPrefix: 'BK' }));
      g.__boookAirwallex = s.provider === 'airwallex' ? s : null;
    } catch { g.__boookAirwallex = null; }
  }
  return (g.__boookAirwallex?.adapter as AirwallexAdapter | undefined) ?? null;
}
export const airwallexSecret = (): string | null => env('AIRWALLEX_WEBHOOK_SECRET') ?? null;

/** The Airwallex payment for one pending app.payment (made once; a repeat returns the same one). The guest is an Airwallex
 *  customer so the card is kept for the damage deposit hold before check-in. */
export async function startAirwallex(a: AirwallexAdapter, p: { payment_id: string; amount_cents: number; to: string | null; name: string | null; party: string; what: string }): Promise<Intent> {
  const customer = p.to ? (await a.createCustomer({ email: p.to, name: p.name ?? p.to, partyId: p.party, idempotencyKey: `customer:${p.party}` })).id : '';
  const i = await a.createIntent({ amountCents: p.amount_cents, customerId: customer, capture: 'automatic', saveCard: true, description: p.what,
    metadata: { payment_id: p.payment_id }, idempotencyKey: `pay:${p.payment_id}` });
  await rpc('payment_ref_set', { p_payment: p.payment_id, p_ref: i.id, p_provider: 'airwallex' });
  return i;
}

/** A new Airwallex payment for the same app.payment, after its old one was closed (same request key, so asking twice gives
 *  one). Null: the database is not waiting for this payment any more, and the new one is closed at once. */
export async function renewAirwallex(a: AirwallexAdapter, paymentId: string, old: Intent): Promise<Intent | null> {
  const i = await a.createIntent({ amountCents: old.amountCents, currency: old.currency, customerId: old.customerId ?? '', capture: 'automatic', saveCard: true, description: old.metadata.description ?? 'BOOOK payment',
    metadata: { ...old.metadata, payment_id: paymentId }, idempotencyKey: `pay:${paymentId}` });
  await rpc('payment_ref_set', { p_payment: paymentId, p_ref: i.id, p_provider: 'airwallex' });
  if (i.status === 'succeeded' || (await rpc<string | null>('payment_ref_get', { p_payment: paymentId })) === i.id) return i;
  await a.cancelIntent(i.id, `closed:${i.id}`);
  return null;
}

/** The Airwallex payment of an app.payment, with a live card form while it is open (null: none was started). */
export async function airwallexFor(a: AirwallexAdapter, paymentId: string): Promise<Intent | null> {
  const ref = await rpc<string | null>('payment_ref_get', { p_payment: paymentId });
  return ref ? a.retrieveIntent(ref) : null;
}

/** The card form did not open in the guest's browser: staff are told, only while that payment can still be paid. */
export async function cardTrouble(paymentId: string, what: string): Promise<void> {
  const aw = airwallexOnly(), i = aw && await airwallexFor(aw, paymentId);
  if (!i || i.metadata?.payment_id !== paymentId || !i.status.startsWith('requires_') || i.status === 'requires_capture') return;
  const about = i.metadata.description ?? 'BOOOK payment';
  await cardTroubleAlert(refused, what, { reference: i.metadata.reference ?? /BK-\d+/.exec(about)?.[0] ?? about, what: about });
}

/** What Airwallex says about a payment, as the app.payment_event of Stripe's words (paid or failed); null: nothing yet. */
export function paymentEventOf(i: Intent, eventId?: string): { event_id: string; type: 'paid' | 'failed'; payment_id: string | null; provider_ref: string; payment_intent: string; customer: string | null } | null {
  const pid = i.metadata?.payment_id;
  const base = { payment_id: pid && /^[0-9a-f-]{36}$/.test(pid) ? pid : null, provider_ref: i.id, payment_intent: i.id, customer: i.customerId || null };
  if (i.status === 'succeeded') return { ...base, event_id: eventId ?? `airwallex:${i.id}:paid`, type: 'paid' };
  if (i.lastError) return { ...base, event_id: eventId ?? `airwallex:${i.id}:failed:${Date.now()}`, type: 'failed' };
  return null;
}
