// REQ-112: when the card form is the problem the button loads the page again; a declined card or a closed window keeps Pay.
// The button's rules are the kit's (useAirwallexCard); this reads them, so a kit that changes them fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOAD_AGAIN, payWithAirwallex, READ_AGAIN } from '@almash/kit/payments/airwallex-browser';

const read = (p: string) => readFileSync(p, 'utf8');
const look = { brand: 'BOOOK', color: '#0A0A0A' };

test('an old page never opens the card window: it says so and nothing was charged', async () => {
  const token = `awx:${btoa(JSON.stringify({ v: 1, env: 'demo', intent: 'int_1', secret: 's', currency: 'CAD', mode: 'auto', save: true, customer: null, left: 0 }))}`;
  const r = await payWithAirwallex(token, look);
  assert.deepEqual([r.ok, r.code], [false, 'lapsed']);
  assert.match(r.error!, /Nothing was charged/);
});

test('every answer about the form itself has a code, so the button loads again; one that may be charged never says that nothing was', () => {
  const kit = read('node_modules/@almash/kit/src/payments/airwallex-browser.ts'), button = read('node_modules/@almash/kit/src/payments/airwallex-card.tsx');
  const said = [...kit.matchAll(/ok: false, (code: '(\w+)', )?error: ('[^']+'|[\w.? ]+)/g)].map((m) => ({ code: m[2], text: m[3]!.trim() }));
  assert.deepEqual([...new Set(said.map((x) => x.code ?? x.text))].sort(), ['CLOSED', 'empty', 'lapsed', 'not_loaded', 'unconfirmed']);
  assert.doesNotMatch(/NOT_CONFIRMED = '([^']+)'/.exec(kit)![1]!, /nothing was charged/i);
  assert.match(button, /r\.code === 'unconfirmed' \? READ_AGAIN : r\.code \? LOAD_AGAIN : ''/);
  assert.ok(LOAD_AGAIN && READ_AGAIN);
});

test('our button uses the token of this page, and tells staff when the form did not open', () => {
  const ours = read('src/features/pay/AirwallexCard.tsx');
  assert.match(ours, /useAirwallexCard\(\{ token: checkoutToken,/);
  assert.match(ours, /onTrouble: \(what\) => cardFormTrouble\(paymentId, what\)/);
});
