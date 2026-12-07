import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bodyFor, callback, firstError, goTarget, initialValues, matches, staffPathFrom } from './logic.ts';

test('forms: required, dates, numbers and lengths are checked with the site words', () => {
  const f = [{ name: 'reason', label: 'Reason (the guest reads it)', kind: 'text' as const, required: true, min: 5 }, { name: 'amount', label: 'Amount', kind: 'number' as const, min: 0.01 }, { name: 'on', label: 'Day', kind: 'date' as const }];
  assert.equal(firstError(f, { reason: '', amount: '1', on: '' }), 'Reason: this is needed.');
  assert.equal(firstError(f, { reason: 'abc', amount: '1', on: '' }), 'Write at least 5 characters.');
  assert.equal(firstError(f, { reason: 'long enough', amount: '0', on: '' }), 'Use 0.01 or more.');
  assert.equal(firstError(f, { reason: 'long enough', amount: 'x', on: '' }), 'Type a number.');
  assert.equal(firstError(f, { reason: 'long enough', amount: '2', on: '1 Feb' }), 'Use the date as year-month-day, for example 2026-02-01.');
  assert.equal(firstError(f, { reason: 'long enough', amount: '2', on: '2026-02-01' }), null);
});
test('buttons: fixed values first, typed values after; go: buttons build a query; search matches words', () => {
  assert.deepEqual(bodyFor({ do: 'refund', label: 'x', p: { id: 'a' } }, { amount: '5' }), { do: 'refund', p: { id: 'a', amount: '5' } });
  assert.equal(goTarget({ do: 'go:/staff/calendar', label: 'Show', p: { from: '2026-01-01' } }, { in: '2026-02-01', out: '2026-02-03' }), '/staff/calendar?from=2026-01-01&in=2026-02-01&out=2026-02-03');
  assert.equal(goTarget({ do: 'refund', label: 'x' }, {}), null);
  assert.deepEqual(initialValues([{ name: 's', label: 's', kind: 'switch' }, { name: 'c', label: 'c', kind: 'checks' }, { name: 't', label: 't', kind: 'text', value: 'hi' }]), { s: false, c: [], t: 'hi' });
  assert.ok(matches({ key: '1', title: 'BK-1 Loft', badges: [{ t: 'Dates clash' }] }, 'clash')); assert.ok(!matches({ key: '1', title: 'BK-1' }, 'zzz'));
});
test('sign-in link: only this sign-in state and a 64 hex code are accepted; staff links open in the app', () => {
  const code = 'a'.repeat(64);
  assert.deepEqual(callback(`boook://staff-signin?code=${code}&state=abc`, 'abc'), { code });
  assert.equal(callback(`boook://staff-signin?code=${code}&state=other`, 'abc'), null);
  assert.equal(callback(`boook://staff-signin?code=short&state=abc`, 'abc'), null);
  assert.equal(callback(`https://evil.example/staff-signin?code=${code}&state=abc`, 'abc'), null);
  assert.equal(staffPathFrom('https://boook.ca/staff/requests/abc?x=1'), '/staff/requests/abc?x=1');
  assert.equal(staffPathFrom('https://boook.ca/staff/app-handoff?c=1'), null);
  assert.equal(staffPathFrom('https://evil.example/staff/requests'), null);
});
