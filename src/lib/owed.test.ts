import { test } from 'node:test';
import assert from 'node:assert/strict';
import { owedTotal } from '@almash/kit/payments/owed';
import { owedRows, type OwedStay } from './owed.ts';

const row = (x: Partial<OwedStay>): OwedStay => ({ key: 'stay:BK-10001', kind: 'stay', number: 'BK-10001', listing: 'Test Loft', cents: 11300, first: false, offer_token: 'a', due_on: '2026-12-20', overdue: true, ...x });
test('still to pay: each amount has its words, its day and the total', () => {
  const r = owedRows([row({}), row({ key: 'claim:1', kind: 'claim', cents: 12000 }), row({ first: true, due_on: null, overdue: false })], null);
  assert.deepEqual(r.map((x) => x.title), ['The rest of your stay at Test Loft', 'Damage claim, Test Loft', 'Your stay at Test Loft']);
  assert.ok(r[0]!.overdue && r[0]!.dueOn === '2026-12-20' && r[2]!.dueOn === null); assert.equal(owedTotal(r)?.cents, 34600); assert.ok(r.every((x) => x.how === null));
});
test('cards off: the row says how to pay, with the reference', () => {
  assert.match(owedRows([row({})], { email: 'pay@example.test', help: 'help@example.test' })[0]!.how!, /\$113\.00 by Interac e-Transfer to pay@example\.test with BK-10001/);
  assert.match(owedRows([row({})], { email: null, help: 'help@example.test' })[0]!.how!, /Write to help@example\.test with BK-10001/);
});
