import 'server-only';
import { rpc } from '@/lib/db/repo';
import { payProvider } from './stays';

// Cleaner tips: the database checks the stay, the amount and the window and makes a pending card payment; the card is
// taken on the card processor's page (Helcim, once BOOOK's card page is built; the test page in tests). The provider's event marks it paid and splits it (app.tip_paid).
export async function startTip(session: string, t: { number: string; pct: number | null; amount: string; note: string }): Promise<{ url: string }> {
  const r = await rpc<{ payment_id: string; amount_cents: number; to: string; number: string }>('account_tip_start', { p_session: session, p: { number: t.number, pct: t.pct, amount: t.amount, note: t.note } });
  const back = `/account/stays/${t.number}`;
  const provider = payProvider();
  if (!provider) throw new Error('not-open');
  // the only provider here is the test one until BOOOK's own Helcim card page is built (owner rule 2026-11-24: nothing on Stripe)
  await rpc('payment_ref_set', { p_payment: r.payment_id, p_ref: `fake_${r.payment_id}`, p_provider: 'fake' });
  return { url: `/pay/test/${r.payment_id}?back=${encodeURIComponent(back)}` };
}
