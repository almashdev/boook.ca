import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookHref, FIVE, promoted, smallRental } from './offer.ts';

test('the five things, in the order of the menu, each on the one list', () => {
  assert.deepEqual(FIVE.map((k) => bookHref(k.type)), ['/book?type=car', '/book?type=boat', '/book?type=jet_ski', '/book?type=stay', '/book?type=chauffeur']);
});
test('a club, an event, a villa and a penthouse are not promoted; a condo, a boat and a car are', () => {
  for (const l of [{ category: 'club' }, { category: 'event' }, { category: 'property', property_type: 'villa' }, { category: 'property', property_type: 'penthouse' }]) assert.equal(promoted(l), false);
  for (const l of [{ category: 'property', property_type: 'condo' }, { category: 'property' }, { category: 'boat' }, { category: 'vehicle' }]) assert.equal(promoted(l), true);
  assert.equal(smallRental('/rentals/villa/toronto'), false); assert.equal(smallRental('/rentals/loft/monthly/toronto'), true);
});
