import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, RULE_FIELDS, ruleValue, whyNight, type Rule } from './pricing-rules.ts';
import { COLUMNS, kindsFor } from './records.ts';
import { basisWords, dayName, hours } from './crew-plan.ts';
import { stayCents } from './quote-nudge.ts';

test('why a night costs what it does, step by step', () => {
  assert.equal(whyNight({ night: '2026-07-03', state: 'free', weekend: true, base_cents: 20000, cents: 23000, min_nights: 2, steps: [{ what: 'season', label: 'Summer', from: 20000, to: 24000 }, { what: 'lead_time', label: 'Last minute', by: -1000 }] }),
    'Listing price $200.00, then Summer $200.00 to $240.00, then Last minute -$10.00');
});
test('a rule goes into its form as it was typed', () => {
  const r = { kind: 'limits', floor_cents: 9950, ceiling_cents: null, pct: null, yearly: false } as unknown as Rule;
  assert.equal(ruleValue(r, 'floor'), '99.5'); assert.equal(ruleValue(r, 'ceiling'), ''); assert.equal(ruleValue(r, 'pct'), '');
});
test('every field of every rule kind is sent and read by the database', () => {
  const sql = readFileSync('db/migrations/0147_pricing_rules.sql', 'utf8');
  for (const k of Object.values(KINDS)) for (const x of k.fields) assert.ok(sql.includes(`p ->> '${x.name}'`), x.name);
  assert.ok(RULE_FIELDS.includes('price') && !RULE_FIELDS.includes('yearly'));
});
test('the price of the stay counts the rule lines, so the weekly nudge compares like with like', () => {
  assert.equal(stayCents({ lines: [{ code: 'nights', label: '', amount_cents: 100 }, { code: 'rule_nights', label: '', amount_cents: 50 }, { code: 'price_limit', label: '', amount_cents: -5 }, { code: 'cleaning', label: '', amount_cents: 9 }] }), 145);
});
test('lists by role; files carry no internal ids', () => {
  assert.deepEqual(kindsFor('crew'), []); assert.deepEqual(kindsFor('operations'), ['stays']); assert.ok(!kindsFor('sales').includes('payments')); assert.ok(!kindsFor('finance').includes('guests'));
  for (const c of Object.values(COLUMNS)) assert.ok(!c.some(([h]) => /\bid\b/i.test(h)));
  assert.equal(COLUMNS.payments.find(([h]) => h === 'Amount')![1]({ amount_cents: -1250 }), '-12.50');
});
test('the crew plan in words', () => {
  assert.equal(hours(45), '45 min'); assert.equal(hours(120), '2 h'); assert.equal(hours(95), '1 h 35 min');
  assert.equal(basisWords({ basis: 'setting', timed: 0 }), 'the set time, none timed yet'); assert.match(dayName('2026-12-24', '2026-12-24'), /^Today, Thursday/);
});
