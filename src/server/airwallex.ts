import 'server-only';
import { airwallexAdapter, airwallexApi, cardRefusedAlert, cardSetupFromEnv, cardTroubleAlert, type AirwallexAdapter, type CardSetup, type Intent } from '@almash/kit/payments';
import { rpc } from '@/lib/db/repo';
import { env, isProduction } from './env';
import { queueMail } from './mail';
import { readFresh } from '@/lib/card-open';

// Card payments on Airwallex (REQ-064, owner: cards run on Airwallex, one joint Almash account).
// Airwallex is on only with AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY (AIRWALLEX_WEBHOOK_SECRET for the webhook);
// with one missing cards are off and the offer shows the Interac e-Transfer steps. Each pending app.payment (a stay or a
// tip) has one Airwallex payment (request key pay:<payment id>); its id is the payment's provider_ref (payment_ref_get).
// Airwallex's answer runs through app.payment_event as Stripe's did. Payouts stay manual: this module never pays anyone out.
const g = globalThis as unknown as { __boookAirwallex?: CardSetup | null };

/** A payment that could not open: an urgent alert and a To do for the Admins and Finance (0124), and the Admins by email. The
 *  database lets one through every 30 minutes a stay, so the moment is part of the email's own key. */
const refused = cardRefusedAlert(() => ({ rpc }), { url: () => '/staff/requests?status=accepted',
  email: async (n) => { const at = Date.now(); for (const to of n.to) await queueMail(to, 'staff_note', { title: n.title, line: n.detail, url: n.url }, `card_refused:${at}`); } });

/** The Airwallex adapter, only when Airwallex is the card processor with its keys (else null: cards off). */
export function airwallexOnly(): AirwallexAdapter | null {
  if (g.__boookAirwallex === undefined) {
    try {
      const s = cardSetupFromEnv({ PAYMENTS_PROVIDER: env('PAYMENTS_PROVIDER'), AIRWALLEX_CLIENT_ID: env('AIRWALLEX_CLIENT_ID'), AIRWALLEX_API_KEY: env('AIRWALLEX_API_KEY'),
        AIRWALLEX_WEBHOOK_SECRET: env('AIRWALLEX_WEBHOOK_SECRET'), AIRWALLEX_ENV: env('AIRWALLEX_ENV'), ALMASH_ENV: isProduction() ? 'production' : 'development' },
      (c) => airwallexAdapter(airwallexApi(c, readFresh), { env: c.env, descriptor: 'BOOOK', brand: 'BOOOK', customerPrefix: 'BK', onRefused: refused }));
      g.__boookAirwallex = s.provider === 'airwallex' ? s : null;
    } catch { g.__boookAirwallex = null; }
  }
  return (g.__boookAirwallex?.adapter as AirwallexAdapter | undefined) ?? null;
}
export const airwallexSecret = (): string | null => env('AIRWALLEX_WEBHOOK_SECRET') ?? null;

/** The Airwallex payment for one pending app.payment (made once; a repeat returns the same one). The guest is an Airwallex
 *  customer so the card is kept for the damage deposit hold before check-in. `hold`: the deposit itself, held and never charged here. */
export async function startAirwallex(a: AirwallexAdapter, p: { payment_id: string; amount_cents: number; to: string | null; name: string | null; party: string; reference: string; what: string; hold?: boolean }): Promise<Intent> {
  const customer = p.to ? (await a.createCustomer({ email: p.to, name: p.name ?? p.to, partyId: p.party, idempotencyKey: `customer:${p.party}` })).id : '';
  const i = await a.createIntent({ amountCents: p.amount_cents, customerId: customer, capture: p.hold ? 'manual' : 'automatic', saveCard: true, description: p.what,
    metadata: { payment_id: p.payment_id, reference: p.reference, brand: 'boook', ...(p.hold ? { kind: 'deposit_hold' } : {}) }, idempotencyKey: `pay:${p.payment_id}` });
  await rpc('payment_ref_set', { p_payment: p.payment_id, p_ref: i.id, p_provider: 'airwallex' });
  return i;
}

/** The Airwallex payment of an app.payment, with a live card form while it is open (null: none was started). */
export async function airwallexFor(a: AirwallexAdapter, paymentId: string): Promise<Intent | null> {
  const ref = await rpc<string | null>('payment_ref_get', { p_payment: paymentId });
  return ref ? a.retrieveIntent(ref) : null;
}

/** The card form did not open in the guest's browser, or stayed empty: staff are told, only while that payment can still be paid. */
export async function cardTrouble(paymentId: string, trouble: unknown): Promise<void> {
  const aw = airwallexOnly(), i = aw && await airwallexFor(aw, paymentId);
  if (!i || i.metadata?.payment_id !== paymentId || (i.status !== 'requires_payment_method' && i.status !== 'requires_action')) return;
  await cardTroubleAlert(refused, trouble, { reference: i.metadata.reference ?? paymentId, what: i.metadata.description ?? 'BOOOK payment' });
}

export { airwallexNotice, paymentEventOf } from '@/lib/card-money';
