import assert from 'node:assert/strict';
import { test } from 'node:test';
import { change, lastTwelve, monthAdd, niceTop, rates } from './performance.ts';

test('rates divide by what was open, and say nothing when nothing was', () => {
  const r = rates([{ available: 20, booked: 10, revenue_cents: 100000 }, { available: 0, booked: 0, revenue_cents: 0 }]);
  assert.deepEqual([r.occupancy, r.nightly_cents, r.per_available_cents], [0.5, 10000, 5000]);
  assert.equal(rates([]).occupancy, null);
});
test('months turn over the year and sit beside last year', () => {
  assert.equal(monthAdd('2027-01', -1), '2026-12'); assert.equal(monthAdd('2026-12', 1), '2027-01');
  const m = (month: string) => ({ month, nights: 30, available: 30, booked: 3, revenue_cents: 1 });
  const l = lastTwelve([m('2026-03'), m('2025-03')], '2026-12-24');
  assert.equal(l.length, 12); assert.equal(l[0]!.month, '2026-01'); assert.equal(l[2]!.before?.month, '2025-03'); assert.equal(l[11]!.now, null);
});
test('changes in words, round axis tops', () => {
  assert.equal(change(150, 100), '50% more'); assert.equal(change(1, 0), null); assert.equal(change(5, 5), 'the same');
  assert.equal(niceTop(1234), 1500); assert.equal(niceTop(0), 1);
});
