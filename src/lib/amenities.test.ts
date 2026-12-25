import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amenities, amenity } from './amenities.ts';

test('codes get names and an icon; unknown ones read as words; doubles show once', () => {
  assert.deepEqual(amenity('wifi'), { code: 'wifi', label: 'Wifi', icon: 'wifi' });
  assert.equal(amenity('workspace').label, 'Desk for work');
  assert.equal(amenity('lake_view').label, 'Lake view');
  assert.deepEqual(amenity('board_games'), { code: 'board_games', label: 'Board games', icon: 'check' });
  assert.deepEqual(amenities(['wifi', 'Wi-Fi', ' ', 'gym']).map((a) => a.label), ['Wifi', 'Gym']);
});
