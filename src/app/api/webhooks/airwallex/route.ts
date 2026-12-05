import { airwallexWebhook } from '@almash/kit/payments';
import { helcimEvent } from '@/server/helcim';
import { airwallexOnly, airwallexSecret } from '@/server/airwallex';
import { paymentEvent } from '@/server/stays';

// Airwallex's webhook. The kit checks the signature on the raw body (fails closed) and reads the payment from Airwallex;
// a stay or tip payment then runs through app.payment_event once per event id, so a guest who closed the card form is
// still confirmed. Deposit holds are recorded by the job that places them. Refund and dispute events are acknowledged
// only: refunds are issued from this site and recorded by its own refund step, and a dispute is answered in Airwallex.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const a = airwallexOnly(), secret = airwallexSecret();
  if (!a || !secret) return Response.json({ error: 'not configured' }, { status: 503 });
  const raw = await req.text();
  const w = await airwallexWebhook(a, raw, { timestamp: req.headers.get('x-timestamp'), signature: req.headers.get('x-signature') }, secret).catch(() => null);
  if (!w) return Response.json({ error: 'processing failed' }, { status: 500 });
  if (!w.ok) return Response.json({ error: w.error }, { status: w.status });
  if (!w.event) return Response.json({ ok: true, ignored: w.ignored ?? w.other?.name });
  try {
    const i = await a.retrieveIntent(String(w.event.data.object.id));
    if (i.metadata?.kind === 'deposit_hold' || !i.metadata?.payment_id) return Response.json({ received: true });
    const e = helcimEvent(i, w.eventId);
    if (e) await paymentEvent(e);
  } catch { return Response.json({ error: 'processing failed' }, { status: 500 }); }
  return Response.json({ received: true });
}
