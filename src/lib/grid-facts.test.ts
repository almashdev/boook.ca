import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FleetCar } from '@almash/kit/fleet-source';
import { carsFor, hostKind } from './grid-facts.ts';

const car = (id: string, o: Partial<FleetCar>) => ({ id, make: 'Sample', model: 'Car', class: 'standard', fuel: 'Gas', ...o }) as FleetCar;
const CARS = [car('a', { class: 'suv', make: 'Toyota', model: 'RAV4' }), car('b', { class: 'economy', fuel: 'Hybrid' }), car('c', { make: 'Mercedes-Benz', model: 'C-Class', class: 'luxury' }), car('d', { make: 'Mazda', model: '3' })];
const ids = (path: string) => carsFor(path, CARS).map((c) => c.id);
test('a car page shows only the partner cars of its own type, fuel or model', () => {
  assert.deepEqual(ids('/cars/suv'), ['a']); assert.deepEqual(ids('/cars/hybrid/daily'), ['b']); assert.deepEqual(ids('/cars/economy/in/canada-ontario-toronto'), ['b']);
  assert.deepEqual(ids('/car-models/toyota-rav4'), ['a']); assert.deepEqual(ids('/car-models/mercedes-c-class'), ['c']); assert.deepEqual(ids('/car-models/mazda-3'), ['d']);
  assert.deepEqual(ids('/cars/limousine'), []); assert.deepEqual(ids('/stays/condo'), []); assert.equal(carsFor('/cars/suv', Array.from({ length: 9 }, (_, n) => car(`s${n}`, { class: 'suv' }))).length, 6);
});
test('only the earnings and pricing pages of a stay, a boat or a jet ski show asking prices', () => {
  assert.equal(hostKind('/host/condo/pricing'), 'stay'); assert.equal(hostKind('/host/pontoon/earnings/in/canada-ontario-barrie'), 'boat'); assert.equal(hostKind('/host/jet-ski/pricing'), 'jet_ski');
  for (const p of ['/host/condo/rules', '/host/condo', '/host/suv/pricing', '/stays/condo/pricing']) assert.equal(hostKind(p), null, p);
});
