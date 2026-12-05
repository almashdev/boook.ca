import 'server-only';
import { rpc } from '@/lib/db/repo';
import { payProvider } from './stays';
import { helcimOnly, startHelcim } from './helcim';
import { airwallexOnly, startAirwallex } from './airwallex';

// Cleaner tips: the database checks the stay, the amount and the window and makes a pending card payment; the card is
// taken in Helcim's card window (/pay/card, src/server/helcim.ts; the test page in tests). The provider's event marks it paid and splits it (app.tip_paid).
export async function startTip(session: string, t: { number: string; pct: number | null; amount: string; note: string }): Promise<{ url: string }> {
  const r = await rpc<{ payment_id: string; amount_cents: number; to: string; number: string }>('account_tip_start', { p_session: session, p: { number: t.number, pct: t.pct, amount: t.amount, note: t.note } });
  const back = `/account/stays/${t.number}`;
  const provider = payProvider();
  if (!provider) throw new Error('not-open');
  // owner rule 2026-11-24: cards on Helcim only (the test processor in tests)
  const h = provider === 'helcim' ? helcimOnly() : null;
  if (h) {
    // a tip keeps no card (no Helcim customer)
    await startHelcim(h, { payment_id: r.payment_id, amount_cents: r.amount_cents, to: null, name: null, party: r.payment_id, what: `BOOOK tip ${r.number}` });
    return { url: `/pay/card/${r.payment_id}?back=${encodeURIComponent(back)}` };
  }
  const aw = provider === 'airwallex' ? airwallexOnly() : null;
  if (aw) {
    await startAirwallex(aw, { payment_id: r.payment_id, amount_cents: r.amount_cents, to: null, name: null, party: r.payment_id, what: `BOOOK tip ${r.number}` });
    return { url: `/pay/card/${r.payment_id}?back=${encodeURIComponent(back)}` };
  }
  await rpc('payment_ref_set', { p_payment: r.payment_id, p_ref: `fake_${r.payment_id}`, p_provider: 'fake' });
  return { url: `/pay/test/${r.payment_id}?back=${encodeURIComponent(back)}` };
}
