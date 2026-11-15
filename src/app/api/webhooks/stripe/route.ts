import { readWebhook } from '@almash/kit/payments';
import { rpc } from '@/lib/db/repo';
import { paymentEvent, webhookSecret } from '@/server/stays';

// Stripe's events. The signature is checked on the raw body before anything is read; without the secret every call is
// refused. Each event is handled once (the database keeps its id).
export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();
  const v = readWebhook({ secretKey: '', webhookSecret: webhookSecret() ?? undefined }, raw, req.headers.get('stripe-signature'));
  if (!v.ok) return new Response('Not accepted', { status: 400 });
  const o = v.event.data.object as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === 'string' ? x : null);
  const meta = (o.metadata ?? {}) as Record<string, unknown>;
  // payout accounts (owners, referral partners) and the transfers that pay them (kit payout queue)
  if (v.event.type === 'account.updated') {
    const req = (o.requirements ?? {}) as Record<string, unknown>;
    await rpc('connect_account_sync', { p: { account_id: str(o.id), party_id: str(meta.party_id), charges_enabled: o.charges_enabled === true, payouts_enabled: o.payouts_enabled === true,
      details_submitted: o.details_submitted === true, country: str(o.country), currently_due: Array.isArray(req.currently_due) ? req.currently_due : [], disabled_reason: str(req.disabled_reason) } });
    return Response.json({ received: true });
  }
  if (v.event.type.startsWith('transfer.')) {
    await rpc('payout_transfer_event', { p: { transfer_id: str(o.id), amount_reversed: typeof o.amount_reversed === 'number' ? o.amount_reversed : 0, reversed: o.reversed === true, payout_id: str(meta.payout_id) } });
    return Response.json({ received: true });
  }
  if (meta.kind === 'deposit_hold') return Response.json({ received: true });      // holds are recorded by the job that places them
  const base = { event_id: v.event.id, payment_id: str(meta.payment_id) ?? str(o.client_reference_id), payment_intent: str(o.payment_intent) ?? (v.event.type.startsWith('payment_intent.') ? str(o.id) : null), customer: str(o.customer) };
  if (v.event.type === 'checkout.session.completed' && o.payment_status === 'paid') await paymentEvent({ ...base, type: 'paid', provider_ref: str(o.id) });
  else if (v.event.type === 'checkout.session.async_payment_failed' || v.event.type === 'payment_intent.payment_failed') await paymentEvent({ ...base, type: 'failed' });
  else if (v.event.type === 'charge.dispute.created') await paymentEvent({ ...base, type: 'dispute', payment_id: null });
  return Response.json({ received: true });
}
