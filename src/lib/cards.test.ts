import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSlugs, readTrip, similarTo, type Card } from './cards.ts';

const card = (slug: string, o: Partial<Card> = {}): Card => ({ slug, category: 'property', title: slug, location: 'King West', market: 'Toronto', description: '', price_cents: 20000, price_unit: 'night', max_guests: 4, images: [], available: true, is_sample: false, bedrooms: 2, beds: 2, baths: 1, amenities: ['wifi', 'parking'], ...o });
const all = [card('a'), card('b', { price_cents: 9000, bedrooms: 1, max_guests: 2, amenities: ['Wi-Fi'] }), card('c', { market: 'GTA', price_cents: 40000, bedrooms: 4, max_guests: 10 }), card('boat', { category: 'boat', bedrooms: null, amenities: [] })];
const slugs = (x: Card[]) => x.map((l) => l.slug).join();

test('a trip in an address: bad dates and odd numbers are left out', () => {
  assert.deepEqual(readTrip(new URLSearchParams('from=2027-01-03&to=2027-01-06&guests=6')), { from: '2027-01-03', to: '2027-01-06', guests: 6 });
  assert.deepEqual(readTrip(new URLSearchParams('from=2027-01-06&to=2027-01-03&guests=-2')), { from: '2027-01-06', to: '', guests: 1 });
});
test('similar places and slug lists', () => {
  assert.equal(slugs(similarTo(all[0]!, all)), 'b,c');
  assert.deepEqual(cleanSlugs('a1,a1,../x,B,loft-two'), ['a1', 'loft-two']);
});
