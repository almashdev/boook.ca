import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { dollars, estimateCents, nightsBetween, nightsOverlap } from './money.ts';
import { SCHEMA_MARKER } from './schema-marker.ts';

test('estimate: per night times nights, never times guests (the old site multiplied by guests)', () => {
  assert.equal(estimateCents(20000, 'night', 3, 4), 60000);
  assert.equal(estimateCents(5000, 'person', 3, 4), 20000);
  assert.equal(estimateCents(90000, 'evening', 2, 6), 90000);
  assert.equal(estimateCents(12000, 'day', 0, 1), 12000);
});
test('nights: the check-out day is free', () => {
  assert.equal(nightsBetween('2026-12-01', '2026-12-04'), 3);
  assert.equal(nightsBetween('2026-12-04', '2026-12-04'), 0);
  assert.equal(nightsBetween('', '2026-12-04'), 0);
  assert.equal(nightsOverlap('2026-12-01', '2026-12-04', '2026-12-04', '2026-12-06'), false);
  assert.equal(nightsOverlap('2026-12-01', '2026-12-04', '2026-12-03', '2026-12-06'), true);
});
test('dollars', () => { assert.equal(dollars(24900), '$249'); assert.equal(dollars(24950), '$249.50'); });
test('SCHEMA_MARKER equals the newest migration', () => {
  const newest = readdirSync(new URL('../../db/migrations', import.meta.url)).filter((f) => f.endsWith('.sql')).sort().at(-1)!.slice(0, 4);
  assert.equal(SCHEMA_MARKER, newest);
});
