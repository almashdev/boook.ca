// The one Stripe call the kit does not have: a hosted Checkout page that also keeps the card for the damage deposit
// hold (the kit's own checkout keeps no card, and its other flows confirm a card in a frame on our page). Holds,
// releases and refunds use the kit's payments adapter (src/server/stays.ts). Listed for the kit in OWNER_STEPS.md.
export interface StripeKey { secretKey: string; baseUrl?: string }
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

async function call<T>(c: StripeKey, path: string, body: Record<string, string | number | undefined>, idem: string, fetcher: typeof fetch): Promise<Result<T>> {
  const form = new URLSearchParams(Object.entries(body).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();
  try {
    const r = await fetcher(`${c.baseUrl ?? 'https://api.stripe.com'}${path}`, { method: 'POST', body: form, signal: AbortSignal.timeout(15_000),
      headers: { authorization: `Bearer ${c.secretKey}`, 'content-type': 'application/x-www-form-urlencoded', 'idempotency-key': idem } });
    const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
    return r.ok ? { ok: true, data: j } : { ok: false, error: j.error?.message ?? `the payment provider answered ${r.status}`, status: r.status };
  } catch { return { ok: false, error: 'the payment provider could not be reached', status: 0 }; }
}

export interface StayCheckout { paymentId: string; amountCents: number; name: string; email?: string | null; successUrl: string; cancelUrl: string; saveCard: boolean }
/** One line, one amount. The card is kept for the deposit hold only when a hold will follow. */
export const stayCheckout = (c: StripeKey, i: StayCheckout, fetcher: typeof fetch = fetch) =>
  call<{ id: string; url: string }>(c, '/v1/checkout/sessions', {
    mode: 'payment', 'line_items[0][quantity]': 1, 'line_items[0][price_data][currency]': 'cad', 'line_items[0][price_data][unit_amount]': i.amountCents,
    'line_items[0][price_data][product_data][name]': i.name, success_url: i.successUrl, cancel_url: i.cancelUrl, client_reference_id: i.paymentId, customer_email: i.email ?? undefined,
    'metadata[payment_id]': i.paymentId, 'payment_intent_data[metadata][payment_id]': i.paymentId,
    ...(i.saveCard ? { customer_creation: 'always', 'payment_intent_data[setup_future_usage]': 'off_session' } : {})
  }, `stay:${i.paymentId}:${i.amountCents}`, fetcher);
