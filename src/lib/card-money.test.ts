import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { airwallexAdapter } from '@almash/kit/src/payments/airwallex.ts';
import { airwallexApi } from '@almash/kit/src/payments/airwallex-api.ts';
import { dueDay, airwallexNotice, holdDeposit, paymentEventOf, refundOnce, type DepositDue } from './card-money.ts';

// Airwallex over HTTP, stubbed: the real client and adapter of the kit run against these answers.
type Answer = { status?: number; body: unknown };
function stub(routes: Record<string, (body: Record<string, unknown>) => Answer>) {
  const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
  const f = (async (url: string | URL, init?: RequestInit) => {
    const path = new URL(String(url)).pathname, body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
    calls.push({ path, body });
    if (path.endsWith('/authentication/login')) return Response.json({ token: 't', expires_at: new Date(Date.now() + 1.8e6).toISOString() });
    const hit = Object.entries(routes).find(([p]) => path.endsWith(p));
    if (!hit) return Response.json({ message: `no stub for ${path}` }, { status: 404 });
    const a = hit[1](body);
    return Response.json(a.body, { status: a.status ?? 200 });
  }) as typeof fetch;
  return { adapter: airwallexAdapter(airwallexApi({ clientId: 'c', apiKey: 'k', env: 'demo' }, f), { env: 'demo', descriptor: 'BOOOK', brand: 'BOOOK', customerPrefix: 'BK' }), calls };
}
const paid = (over: Record<string, unknown> = {}) => ({ id: 'int_stay', status: 'SUCCEEDED', amount: 200, captured_amount: 200, currency: 'CAD', customer_id: 'cus_1', payment_consent_id: 'cst_1', metadata: { payment_id: '00000000-0000-4000-8000-000000000001', brand: 'boook' }, ...over });
const due: DepositDue = { booking_id: 'b1', number: 'BK-1001', amount_cents: 50_000, provider: 'airwallex', customer: null, payment_intent: 'int_stay', try: 0 };
const hold = (status: string) => ({ id: 'int_hold', status, amount: 500, currency: 'CAD', customer_id: 'cus_1', payment_consent_id: 'cst_1', created_at: new Date().toISOString(), metadata: {} });

test('the hold is placed on the consent the stay payment kept, authorised and never captured', async () => {
  const s = stub({ '/payment_intents/int_stay': () => ({ body: paid() }), '/payment_intents/create': () => ({ body: hold('REQUIRES_PAYMENT_METHOD') }), '/payment_intents/int_hold/confirm': () => ({ body: hold('REQUIRES_CAPTURE') }) });
  assert.deepEqual(await holdDeposit(s.adapter, due), { ok: true, ref: 'int_hold' });
  const made = s.calls.find((c) => c.path.endsWith('/create'))!.body, conf = s.calls.find((c) => c.path.endsWith('/confirm'))!.body;
  assert.equal(made.amount, 500); assert.equal(made.customer_id, 'cus_1');
  assert.equal(conf.payment_consent_id, 'cst_1');
  assert.equal((conf.payment_method_options as { card: { auto_capture: boolean } }).card.auto_capture, false);
});

test('a card that was not kept is no card: nothing is asked of Airwallex', async () => {
  const s = stub({ '/payment_intents/int_stay': () => ({ body: paid({ payment_consent_id: undefined }) }) });
  const r = await holdDeposit(s.adapter, due);
  assert.equal('ok' in r && !r.ok && r.why, 'no_card');
  assert.ok(!s.calls.some((c) => c.path.endsWith('/create')));
  assert.equal(((await holdDeposit(null, due)) as { why?: string }).why, 'no_card');
});

test('a refused hold is a decline; an outage records nothing and asks again under the same key', async () => {
  const no = stub({ '/payment_intents/int_stay': () => ({ body: paid() }), '/payment_intents/create': () => ({ body: hold('REQUIRES_PAYMENT_METHOD') }), '/payment_intents/int_hold': () => ({ body: hold('REQUIRES_PAYMENT_METHOD') }), '/confirm': () => ({ status: 400, body: { code: 'issuer_declined', message: 'The card issuer declined.' } }) });
  assert.deepEqual(await holdDeposit(no.adapter, due), { ok: false, why: 'declined', error: 'The card issuer declined.' });
  const down = stub({ '/payment_intents/int_stay': () => ({ body: paid() }), '/payment_intents/create': () => ({ body: hold('REQUIRES_PAYMENT_METHOD') }), '/confirm': () => ({ status: 503, body: { message: 'busy' } }) });
  const a = await holdDeposit(down.adapter, due); await holdDeposit(down.adapter, due);
  assert.ok('retry' in a);
  const keys = down.calls.filter((c) => c.path.endsWith('/create')).map((c) => c.body.request_id);
  assert.equal(new Set(keys).size, 1);
});

test('a payment names its processor and whether it is ours', async () => {
  const s = stub({ '/payment_intents/int_stay': () => ({ body: paid() }) });
  const e = paymentEventOf(await s.adapter.retrieveIntent('int_stay'))!;
  assert.equal(e.type, 'paid'); assert.equal(e.provider, 'airwallex'); assert.equal(e.ours, true); assert.equal(e.customer, 'cus_1');
});

test('a dispute notice is read again from Airwallex and gives its answer date; a failed refund gives its id', async () => {
  const s = stub({ '/payment_disputes': () => ({ body: { items: [{ id: 'dsp_1', payment_intent_id: 'int_stay', status: 'REQUIRES_RESPONSE', due_at: '2027-01-09T00:00:00Z' }], has_more: false } }),
    '/refunds': () => ({ body: { items: [{ id: 'rfd_1', status: 'FAILED', amount: 10 }, { id: 'rfd_2', status: 'SETTLED', amount: 10 }], has_more: false } }) });
  assert.deepEqual(await airwallexNotice(s.adapter, { name: 'payment_dispute.requires_response', object: { id: 'dsp_1', payment_intent_id: 'int_stay' } }), { dispute: { event_id: 'airwallex:dispute:dsp_1', payment_intent: 'int_stay', due: '2027-01-08' } });
  assert.deepEqual(await airwallexNotice(s.adapter, { name: 'refund.failed', object: { id: 'rfd_1', payment_intent_id: 'int_stay' } }), { refund_failed: 'rfd_1' });
  assert.equal(await airwallexNotice(s.adapter, { name: 'refund.failed', object: { id: 'rfd_2', payment_intent_id: 'int_stay' } }), null);
  assert.equal(await airwallexNotice(s.adapter, { name: 'payment_attempt.failed', object: { id: 'x', payment_intent_id: 'int_stay' } }), null);
});

test('a hold the bank answers late is read again, never placed a second time', async () => {
  let now = 'PENDING';
  const s = stub({ '/payment_intents/int_stay': () => ({ body: paid() }), '/payment_intents/create': () => ({ body: hold('REQUIRES_PAYMENT_METHOD') }), '/int_hold/confirm': () => ({ body: hold('PENDING') }), '/payment_intents/int_hold': () => ({ body: hold(now) }) });
  assert.ok('retry' in await holdDeposit(s.adapter, due));
  now = 'REQUIRES_CAPTURE';
  assert.deepEqual(await holdDeposit(s.adapter, due), { ok: true, ref: 'int_hold' });
});

test('a refund with no answer is not refused, and one that went through is found, not sent again', async () => {
  const r = { refund_id: 'r1', payment_intent: 'int_stay', amount_cents: 20_000 }, made: Array<Record<string, unknown>> = [];
  let sent = 0;
  const s = stub({ '/payment_intents/int_stay': () => ({ body: paid() }), '/refunds': () => ({ body: { items: made, has_more: false } }),
    '/refunds/create': (b) => { sent++; made.push({ id: 'rfd_1', status: 'RECEIVED', amount: b.amount, metadata: b.metadata }); return { status: 504, body: { message: 'gateway timeout' } }; } });
  assert.ok('retry' in await refundOnce(s.adapter, r));
  assert.deepEqual(await refundOnce(s.adapter, r), { ok: true, ref: 'rfd_1' });
  assert.equal(sent, 1);
  made[0]!.status = 'FAILED';
  assert.equal((await refundOnce(s.adapter, r) as { ok: boolean }).ok, false);
});

test('the last day of a dispute is the day in Toronto', () => {
  assert.equal(dueDay('2026-12-31T00:00:00+0000'), '2026-12-30'); assert.equal(dueDay('2026-12-31T17:00:00Z'), '2026-12-31'); assert.equal(dueDay('2026-12-31'), '2026-12-31'); assert.equal(dueDay(null), null); assert.equal(dueDay('soon'), null);
});
// pages show the day of a moment (paid, signed, asked) by its first ten characters: right only while the database answers in Toronto time
test('the database answers in Toronto time', () => { assert.match(readFileSync(new URL('./db/repo.ts', import.meta.url), 'utf8'), /connection: \{ TimeZone: 'America\/Toronto' \}/); });
