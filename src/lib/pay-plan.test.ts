import assert from 'node:assert/strict';
import { test } from 'node:test';
import { payWords, planLines, type PlanPart } from './pay-plan.ts';

const plan: PlanPart[] = [{ n: 1, due_on: '2027-01-02', cents: 300000, open_cents: 0, late: false }, { n: 2, due_on: '2027-02-10', cents: 300000, open_cents: 100000, late: true }, { n: 3, due_on: '2027-03-10', cents: 300001, open_cents: 300001, late: false }];
test('each part says when and where it stands', () => {
  assert.deepEqual(planLines(plan), [['When you sign', '$3,000.00, paid'], ['By Feb 10, 2027', '$3,000.00, $1,000.00 left, late'], ['By Mar 10, 2027', '$3,000.01']]);
  assert.deepEqual(planLines(null), []);
});
test('the pay card names what is next', () => {
  const o = { total_cents: 900001, due_cents: 900001, pay_now_cents: 300000, pay_due_cents: 300000, paid: false, plan };
  assert.equal(payWords(o).title, 'Pay the first part to confirm');
  assert.equal(payWords({ ...o, paid: true, due_cents: 600001 }).title, 'This part is due');
  assert.match(payWords({ ...o, paid: true, due_cents: 600001, pay_due_cents: 0 }).body, /^Nothing is due today\..*We have \$3,000\.00 of \$9,000\.01\.$/);
  assert.equal(payWords({ ...o, plan: null }).title, 'Pay to confirm'); assert.equal(payWords({ ...o, plan: null, due_cents: 100 }).title, 'Pay the balance');
});
