// REQ-112: a card page opened again later still takes the payment, says done only when it is paid, and never leaves two
// payments that could both be charged. The kit's own adapter runs over a pretend Airwallex.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { airwallexAdapter, airwallexApi, type AirwallexApi } from '@almash/kit/payments';
import { openCard, readFresh } from './card-open.ts';

interface Raw { id: string; request_id: string; status: string; amount: number; currency: string; client_secret: string; created_at: string; metadata: Record<string, string>; captured_amount?: number }
function pretend() {
  const all: Raw[] = []; const f = { all, beforeCancel: null as ((i: Raw) => void) | null, cancelFails: false };
  const find = (id: string) => all.find((x) => x.id === id)!;
  const api = {
    async createIntent(r: { request_id: string; amount: number; currency: string; metadata: Record<string, string> }) {
      const first = all.find((x) => x.request_id === r.request_id); if (first) return { ...first };
      const i: Raw = { id: `int_${all.length + 1}`, request_id: r.request_id, status: 'REQUIRES_PAYMENT_METHOD', amount: r.amount, currency: r.currency, client_secret: 's', created_at: new Date().toISOString(), metadata: r.metadata };
      all.push(i); return { ...i };
    },
    async intents() { return { items: all.map((x) => ({ ...x })), has_more: false }; },
    async intent(id: string) { return { ...find(id) }; },
    async cancel(id: string) {
      const i = find(id); f.beforeCancel?.(i);
      if (f.cancelFails || i.status === 'SUCCEEDED') throw new Error('not cancelled');
      i.status = 'CANCELLED'; return { ...i };
    }
  } as unknown as AirwallexApi;
  const a = airwallexAdapter(api, { env: 'demo', descriptor: 'TEST', brand: 'Test', customerPrefix: 'T' });
  const make = () => a.createIntent({ amountCents: 12000, customerId: '', description: 'Stay', metadata: { payment_id: 'p1' }, idempotencyKey: 'pay:p1' });
  return { f, a, make, open: () => all.filter((x) => x.status.startsWith('REQUIRES')).length };
}
const at = (t: TestContext) => t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-03-02T15:00:00Z') });

test('an unpaid payment opened again hours later has a working card form, and only one payment is open', async (t) => {
  at(t); const { f, a, make, open } = pretend(); const first = await make();
  const soon = await openCard(a, first.id, make);
  assert.equal(soon.state === 'pay' && soon.intent.id, first.id, 'while the form still works it is the same payment');
  t.mock.timers.tick(3 * 3_600_000);
  const later = await openCard(a, first.id, make);
  assert.ok(later.state === 'pay' && later.token); assert.notEqual(later.state === 'pay' && later.intent.id, first.id);
  assert.equal(open(), 1); assert.equal(f.all[0]!.status, 'CANCELLED');
  // a visit that still knows only the closed one is given the open one, not a third
  const other = await openCard(a, first.id, make);
  assert.deepEqual([other.state === 'pay' && other.intent.id, f.all.length], [later.state === 'pay' && later.intent.id, 2]);
});

test('a card check at the bank that was left half way can be paid later too', async (t) => {
  at(t); const { f, a, make, open } = pretend(); const first = await make();
  f.all[0]!.status = 'REQUIRES_CUSTOMER_ACTION';
  t.mock.timers.tick(3_600_000);
  assert.equal((await openCard(a, first.id, make)).state, 'pay'); assert.equal(open(), 1);
});

test('done only when it is paid; while the bank works on it there is no form and no new payment', async (t) => {
  at(t); const { f, a, make } = pretend(); const first = await make();
  t.mock.timers.tick(3_600_000);
  for (const [status, state] of [['SUCCEEDED', 'done'], ['PENDING', 'checking'], ['REQUIRES_CAPTURE', 'checking']] as const) {
    f.all[0]!.status = status;
    assert.equal((await openCard(a, first.id, make)).state, state); assert.equal(f.all.length, 1, status);
  }
});

test('paid at the moment it is being closed: that payment is the answer; one that cannot be closed stops the new one', async (t) => {
  at(t); const { f, a, make } = pretend(); const first = await make();
  t.mock.timers.tick(3_600_000);
  f.cancelFails = true;
  await assert.rejects(openCard(a, first.id, make), /not cancelled/); assert.equal(f.all.length, 1);
  f.cancelFails = false; f.beforeCancel = (i) => { i.status = 'SUCCEEDED'; };
  assert.equal((await openCard(a, first.id, make)).state, 'done'); assert.equal(f.all.length, 1);
});

test('the database decides: paid another way or moved on goes to that address, over is closed', async (t) => {
  at(t); const { f, a, make, open } = pretend(); const first = await make();
  t.mock.timers.tick(3_600_000);
  assert.deepEqual(await openCard(a, first.id, async () => '/offer/x?paid=1'), { state: 'go', url: '/offer/x?paid=1' });
  assert.deepEqual(await openCard(a, first.id, async () => null), { state: 'closed' });
  assert.deepEqual([open(), f.all.length], [0, 1]);
});

test('a form that still works is closed when its payment is not owed any more: paid another way, another amount, a cancelled stay', async (t) => {
  at(t); const { f, a, make, open } = pretend(); const first = await make();
  assert.deepEqual(await openCard(a, first.id, async () => '/offer/x?paid=1', async () => false), { state: 'go', url: '/offer/x?paid=1' });
  assert.equal(open(), 0);
  const { a: b, make: make2, open: open2 } = pretend(); const second = await make2();
  await assert.rejects(openCard(b, second.id, async () => { throw new Error('This stay is cancelled.'); }, async () => false), /cancelled/);
  assert.equal(open2(), 0);
  // it could not be closed: no form is handed out for money that is not owed
  const { f: g, a: c, make: make3 } = pretend(); const third = await make3(); g.cancelFails = true;
  await assert.rejects(openCard(c, third.id, async () => '/x', async () => false), /not cancelled/);
  assert.equal(f.all.length + g.all.length, 2);
});

test('every read of a payment is really sent: a page never works from a remembered answer', async (t) => {
  const signals: boolean[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    signals.push(!!init?.signal);
    return new Response(JSON.stringify(String(url).endsWith('/login') ? { token: 't' } : { id: 'int_1', status: 'CANCELLED' }), { status: 200 });
  });
  const api = airwallexApi({ clientId: 'id', apiKey: 'key', env: 'demo' }, readFresh);
  await api.intent('int_1'); await api.intent('int_1');
  assert.deepEqual(signals, [true, true, true], 'the framework only remembers calls without a signal');
});
