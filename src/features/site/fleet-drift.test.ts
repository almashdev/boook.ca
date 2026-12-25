import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fleetDrift } from './fleet-drift.ts';

const car = (id: string, daily_cad = 80) => ({ id, daily_cad });
test('the shown cars against their feed', () => {
  assert.equal(fleetDrift([car('a'), car('b')], [car('b'), car('a')]), null);
  assert.equal(fleetDrift([car('a'), car('a'), car('x'), car('p')], [car('a'), car('new'), car('p', 90)]), '1 missing, 1 no longer there, 1 with an old price, 1 shown twice');
});
