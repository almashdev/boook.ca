import 'server-only';
import { cardSetupFromEnv, dbHelcimStore, helcimAdapter, type CardSetup, type HelcimAdapter, type Intent, type PaymentsDb } from '@almash/kit/payments';
import { rpc } from '@/lib/db/repo';
import { env, isProduction } from './env';

// Card payments on Helcim (owner rule 2026-11-24: Helcim only, nothing on Stripe), ported from EJAR
// (src/integrations/payments). Helcim is on only with HELCIM_API_TOKEN and HELCIM_VERIFIER_TOKEN; with one missing cards
// are off and the offer shows the Interac e-Transfer steps. Each pending app.payment (a stay or a tip) has one Helcim
// payment (key pay:<payment id>); its id is the payment's provider_ref, and Helcim's answer runs through
// app.payment_event as Stripe's did. Payouts stay manual (Helcim has no Connect): this module never pays anyone out.
const g = globalThis as unknown as { __boookHelcim?: CardSetup | null };
// the kit store calls its own app.helcim_* functions by name (0050); the names are checked there
export const helcimDb: PaymentsDb = { rpc: async <T>(fn: string, args?: Record<string, unknown>) => (await rpc(fn as never, (args ?? {}) as never)) as T };
const store = dbHelcimStore(helcimDb);

/** The Helcim adapter, only when Helcim is the card processor with its keys (else null: cards off). */
export function helcimOnly(): HelcimAdapter | null {
  if (g.__boookHelcim === undefined) {
    try {
      const s = cardSetupFromEnv({ PAYMENTS_PROVIDER: env('PAYMENTS_PROVIDER'), HELCIM_API_TOKEN: env('HELCIM_API_TOKEN'), HELCIM_VERIFIER_TOKEN: env('HELCIM_VERIFIER_TOKEN'),
        HELCIM_TERMINAL_ID: env('HELCIM_TERMINAL_ID'), ALMASH_ENV: isProduction() ? 'production' : 'development' },
      (token, terminalId) => helcimAdapter(token, store, { terminalId, customerPrefix: 'BK' }));
      g.__boookHelcim = s.provider === 'helcim' ? s : null;
    } catch { g.__boookHelcim = null; }
  }
  return (g.__boookHelcim?.adapter as HelcimAdapter | undefined) ?? null;
}
export const helcimVerifier = (): string | null => env('HELCIM_VERIFIER_TOKEN') ?? null;

/** The Helcim payment for one pending app.payment (made once; a repeat returns the same one). The guest is a Helcim
 *  customer so the card is kept for the damage deposit hold before check-in. */
export async function startHelcim(h: HelcimAdapter, p: { payment_id: string; amount_cents: number; to: string | null; name: string | null; party: string; what: string }): Promise<Intent> {
  const customer = p.to ? (await h.createCustomer({ email: p.to, name: p.name ?? p.to, partyId: p.party, idempotencyKey: `customer:${p.party}` })).id : '';
  const i = await h.createIntent({ amountCents: p.amount_cents, customerId: customer, capture: 'automatic', saveCard: true, description: p.what,
    metadata: { payment_id: p.payment_id }, idempotencyKey: `pay:${p.payment_id}` });
  await rpc('payment_ref_set', { p_payment: p.payment_id, p_ref: i.id, p_provider: 'helcim' });
  return i;
}

/** The Helcim payment of an app.payment, with a live card window while it is open (null: none was started). */
export async function helcimFor(h: HelcimAdapter, paymentId: string): Promise<Intent | null> {
  const row = await store.byKey(`pay:${paymentId}`);
  return row ? h.retrieveIntent(row.id) : null;
}

/** What Helcim or Airwallex says about a payment (the id tells which), as the app.payment_event of Stripe's words (paid or failed); null: nothing yet. */
export function helcimEvent(i: Intent, eventId?: string): { event_id: string; type: 'paid' | 'failed'; payment_id: string | null; provider_ref: string; payment_intent: string; customer: string | null } | null {
  const pid = i.metadata?.payment_id;
  const who = i.id.startsWith('hc_') ? 'helcim' : 'airwallex';
  const base = { payment_id: pid && /^[0-9a-f-]{36}$/.test(pid) ? pid : null, provider_ref: i.id, payment_intent: i.id, customer: i.customerId || null };
  if (i.status === 'succeeded') return { ...base, event_id: eventId ?? `${who}:${i.id}:paid`, type: 'paid' };
  if (i.lastError) return { ...base, event_id: eventId ?? `${who}:${i.id}:failed:${Date.now()}`, type: 'failed' };
  return null;
}
