import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampNum, DEFAULT_TIERS, feePct, money, property, vehicle } from './calc.ts';

test('property maths matches the site (180 a night, 72%, 80 cleaning, one listing)', () => {
  const r = property({ rate: 180, occupancy: 72, cleaning: 80, pct: feePct('1', DEFAULT_TIERS) });
  assert.equal(Math.round(r.gross), 3888); assert.equal(Math.round(r.fee), 1361); assert.equal(r.net, r.gross - r.fee);   // the cleaning fee is BOOOK's unless the setting gives it to the owner
  const own = property({ rate: 180, occupancy: 72, cleaning: 80, pct: 0.35, stay: 4, cleaningTo: 'owner' });
  assert.ok(Math.abs(own.bookings - 5.4) < 1e-9); assert.ok(Math.abs(own.net - (own.gross + 80 * 5.4 - own.fee)) < 1e-9);
  assert.ok(Math.abs(r.annual - r.net * 12) < 1e-9);
  assert.ok(Math.abs(r.bookings - 6.171428) < 1e-4);
});
test('vehicle maths and fee bands', () => {
  const r = vehicle({ rate: 95, days: 18, insurance: 200, pct: feePct('2 to 3', DEFAULT_TIERS) });
  assert.equal(r.gross, 1710); assert.equal(Math.round(r.fee), 479); assert.equal(Math.round(r.net), 1031);
  assert.equal(feePct('nope', DEFAULT_TIERS), 0.35); assert.equal(feePct('11+', DEFAULT_TIERS), 0.15);
});
test('money and clamp', () => {
  assert.equal(money(1234567.4), '$1,234,567'); assert.equal(money(-479.2), '-$479');
  assert.equal(clampNum('x', 50, 1500), 50); assert.equal(clampNum(9999, 50, 1500), 1500); assert.equal(clampNum('200', 50, 1500), 200);
});
