import { airwallexWebhook } from '@almash/kit/payments';
import { rpc } from '@/lib/db/repo';
import { airwallexNotice, airwallexOnly, airwallexSecret, paymentEventOf } from '@/server/airwallex';
import { paymentEvent } from '@/server/stays';
import { settleHold } from '@/server/deposit-hold';

// Airwallex's webhook. The kit checks the signature on the raw body (fails closed) and reads the payment from Airwallex;
// a stay or tip payment then runs through app.payment_event once per event id, so a guest who closed the card form is
// still confirmed. A deposit hold the guest placed on the card page is
// recorded here too; one the job placed carries no payment id, because the job records it. A dispute opens Finance's To do with its answer
// date, and a refund Airwallex could not send goes back to Finance.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const a = airwallexOnly(), secret = airwallexSecret();
  if (!a || !secret) return Response.json({ error: 'not configured' }, { status: 503 });
  const raw = await req.text();
  const w = await airwallexWebhook(a, raw, { timestamp: req.headers.get('x-timestamp'), signature: req.headers.get('x-signature') }, secret).catch(() => null);
  if (!w) return Response.json({ error: 'processing failed' }, { status: 500 });
  if (!w.ok) return Response.json({ error: w.error }, { status: w.status });
  if (!w.event) {
    if (!w.other) return Response.json({ ok: true, ignored: w.ignored });
    try {
      const n = await airwallexNotice(a, w.other);
      if (n && 'dispute' in n) await paymentEvent({ ...n.dispute, type: 'dispute' });
      else if (n) await rpc('refund_failed', { p_ref: n.refund_failed });
      return Response.json({ received: true });
    } catch { return Response.json({ error: 'processing failed' }, { status: 500 }); }
  }
  try {
    const i = await a.retrieveIntent(String(w.event.data.object.id));
    if (!i.metadata?.payment_id) return Response.json({ received: true });
    if (i.metadata.kind === 'deposit_hold') { await settleHold(i); return Response.json({ received: true }); }
    const e = paymentEventOf(i, w.eventId);
    if (e) await paymentEvent(e);
  } catch { return Response.json({ error: 'processing failed' }, { status: 500 }); }
  return Response.json({ received: true });
}
