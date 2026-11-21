import 'server-only';
import { rpc } from '@/lib/db/repo';
import { stayCheckout } from '@/lib/payments-local/stripe';
import { env, origin } from './env';
import { payProvider } from './stays';

// Cleaner tips: the database checks the stay, the amount and the window and makes a pending card payment; the card is
// taken on the provider's checkout page. The provider's event marks it paid and splits it (app.tip_paid).
export async function startTip(session: string, t: { number: string; pct: number | null; amount: string; note: string }): Promise<{ url: string }> {
  const r = await rpc<{ payment_id: string; amount_cents: number; to: string; number: string }>('account_tip_start', { p_session: session, p: { number: t.number, pct: t.pct, amount: t.amount, note: t.note } });
  const back = `/account/stays/${t.number}`;
  const provider = payProvider();
  if (!provider) throw new Error('not-open');
  if (provider === 'fake') { await rpc('payment_ref_set', { p_payment: r.payment_id, p_ref: `fake_${r.payment_id}`, p_provider: 'fake' }); return { url: `/pay/test/${r.payment_id}?back=${encodeURIComponent(back)}` }; }
  const c = await stayCheckout({ secretKey: env('STRIPE_SECRET_KEY')! }, { paymentId: r.payment_id, amountCents: r.amount_cents, name: `Tip for the BOOOK team, stay ${r.number}`, email: r.to, saveCard: false,
    successUrl: `${origin()}${back}?tipped=1#tip`, cancelUrl: `${origin()}${back}#tip` });
  if (!c.ok) { console.error(`tip checkout could not start (${c.status})`); throw new Error('not-open'); }
  await rpc('payment_ref_set', { p_payment: r.payment_id, p_ref: c.data.id, p_provider: 'stripe' });
  return { url: c.data.url };
}
