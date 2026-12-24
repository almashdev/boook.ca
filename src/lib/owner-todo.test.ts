import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownerTodo } from './owner-todo.ts';

const told = [{ key: 'owner_agreement', title: 'Sign your management agreement', body: 'x', url: '/owner/documents' }, { key: 'owner_payout', title: 'Add your bank account', body: 'x', url: '/owner/payouts' }, { key: 'owner_phone', title: 'Add your mobile number', body: 'x', url: '/owner/profile' }];
test('each task shows once', () => {
  const l = ownerTodo({ to_sign: [{ token: 't', title: 'Management agreement', listing: 'Loft' }], properties: [1], payouts_ready: false, data_checks: told });
  assert.deepEqual(l.map((x) => x.key), ['sign:t', 'payouts', 'owner_phone']);
});
test('a bank account that waits for our check is not asked for again', () => {
  assert.deepEqual(ownerTodo({ to_sign: [], properties: [1], payouts_ready: false, bank_added: true, data_checks: [] }), []);
});
