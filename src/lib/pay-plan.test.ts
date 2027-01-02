import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmedPaid, offerMoney, payWords, planLines, waitingWords, type PlanPart } from './pay-plan.ts';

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
test('a stay paid in parts is fine while no part is due; without parts every cent counts', () => {
  const o = { paid: true, signed: true, due_cents: 600001, pay_now_cents: 300000, pay_due_cents: 0, plan };
  assert.deepEqual(offerMoney(o), { now: 300000, done: true }); assert.deepEqual(offerMoney({ ...o, pay_due_cents: 100 }), { now: 300000, done: false });
  assert.equal(offerMoney({ ...o, plan: null }).done, false); assert.deepEqual(offerMoney({ ...o, due_cents: 0 }), { now: 0, done: true });
});
test('the email that confirms a stay says what came in, never the whole price', () => {
  assert.equal(confirmedPaid({ paid_cents: 300000 }), '$3,000.00'); assert.equal(confirmedPaid({ paid_cents: 300000 }, '$1,000.00'), '$3,000.00');
  assert.equal(confirmedPaid({}, '$20.00'), '$20.00'); assert.equal(confirmedPaid({}), null);
});
test('a statement names the stays that wait for the last part', () => {
  assert.equal(waitingWords([]), null);
  assert.equal(waitingWords(['BK-1001, Long Place']), 'Not on a statement yet: BK-1001, Long Place. The guest pays in parts. The stay goes on the next statement once every part is paid.');
});
