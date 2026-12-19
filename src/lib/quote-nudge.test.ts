import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addNights, nightsOf, nudgeFor, stayCents, weekEnd } from './quote-nudge.ts';

const line = (code: string, amount_cents: number) => ({ code, label: code, amount_cents });
const five = { lines: [line('nights', 50000), line('cleaning', 6000), line('tax', 9000)] };
const seven = { lines: [line('nights', 70000), line('length_discount', -7000), line('cleaning', 6000)] };

test('REQ-103: 5 nights at $100 then the weekly stay price for 7 nights: add 2 nights for $130 more', () => {
  assert.equal(stayCents(five), 50000);
  const n = nudgeFor('2027-03-01', '2027-03-06', five, seven);
  assert.deepEqual(n && n.addNights, 2);
  assert.match(n!.text, /Add 2 more nights and the weekly stay price applies, for \$130 more in total\. Each night costs \$90 instead of \$100\./);
  assert.equal(n!.button, 'Add 2 nights');
});
test('REQ-103: no nudge without a length discount on the 7 night quote, or when the stay is already a week', () => {
  assert.equal(nudgeFor('2027-03-01', '2027-03-06', five, { lines: [line('nights', 70000)] }), null);
  assert.equal(nudgeFor('2027-03-01', '2027-03-06', five, null), null);
  assert.equal(nudgeFor('2027-03-01', '2027-03-09', { lines: [line('nights', 80000)] }, seven), null);
});
test('REQ-103: no nudge when the longer stay\'s dates are not free', () => {
  assert.equal(nudgeFor('2027-03-01', '2027-03-06', five, { ...seven, free: false }), null);
  assert.ok(nudgeFor('2027-03-01', '2027-03-06', five, { ...seven, free: true }));
});
test('REQ-103: the second quote is only asked for 4 to 6 nights', () => {
  assert.equal(nightsOf('2027-03-01', '2027-03-06'), 5);
  assert.equal(weekEnd('2027-03-01', '2027-03-06'), '2027-03-08');
  assert.equal(weekEnd('2027-03-01', '2027-03-03'), null);
  assert.equal(weekEnd('2027-03-01', '2027-03-08'), null);
  assert.equal(addNights('2027-02-27', 2), '2027-03-01');
});
