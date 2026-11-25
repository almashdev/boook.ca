import { helcimWebhook } from '@almash/kit/payments';
import { helcimEvent, helcimOnly, helcimVerifier } from '@/server/helcim';
import { paymentEvent } from '@/server/stays';

// Helcim's webhook (a cardTransaction event), ported from EJAR. The kit checks the signature on the raw body (fails
// closed), reads the transaction from Helcim and ties it to its payment; a stay or tip payment then runs through
// app.payment_event once per event id, so a guest who closed the card window is still confirmed. Deposit holds are
// recorded by the job that places them.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const h = helcimOnly(), secret = helcimVerifier();
  if (!h || !secret) return Response.json({ error: 'not configured' }, { status: 503 });
  const raw = await req.text();
  const w = await helcimWebhook(h, raw, { id: req.headers.get('webhook-id'), timestamp: req.headers.get('webhook-timestamp'), signature: req.headers.get('webhook-signature') }, secret);
  if (!w.ok) return Response.json({ error: w.error }, { status: w.status });
  if (!w.event) return Response.json({ ok: true, ignored: w.ignored });
  try {
    const i = await h.retrieveIntent(String(w.event.data.object.id));
    if (i.metadata?.kind === 'deposit_hold' || !i.metadata?.payment_id) return Response.json({ received: true });
    const e = helcimEvent(i, w.eventId);
    if (e) await paymentEvent(e);
  } catch { return Response.json({ error: 'processing failed' }, { status: 500 }); }
  return Response.json({ received: true });
}
