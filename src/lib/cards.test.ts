import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeCount, amenityOptions, cleanSlugs, closest, filterCards, filterQuery, NO_FILTERS, readFilters, similarTo, type Card } from './cards.ts';

const card = (slug: string, o: Partial<Card> = {}): Card => ({ slug, category: 'property', title: slug, location: 'King West', market: 'Toronto', description: '', price_cents: 20000, price_unit: 'night', max_guests: 4, images: [], available: true, is_sample: false, bedrooms: 2, beds: 2, baths: 1, amenities: ['wifi', 'parking'], ...o });
const all = [card('a'), card('b', { price_cents: 9000, bedrooms: 1, max_guests: 2, amenities: ['Wi-Fi'] }), card('c', { market: 'GTA', price_cents: 40000, bedrooms: 4, max_guests: 10 }), card('boat', { category: 'boat', bedrooms: null, amenities: [] })];
const f = (o: Partial<typeof NO_FILTERS>) => ({ ...NO_FILTERS, ...o });
const slugs = (x: Card[]) => x.map((l) => l.slug).join();

test('filters: price, bedrooms, amenities by name, taken dates and the order', () => {
  assert.equal(slugs(filterCards(all, f({ max: 200 }))), 'a,b,boat');
  assert.equal(slugs(filterCards(all, f({ beds: 2, type: 'property' }))), 'a,c');
  assert.equal(slugs(filterCards(all, f({ am: ['Wifi'], sort: 'low' }))), 'b,a,c');
  assert.equal(slugs(filterCards(all, f({}), new Set(['a']))), 'b,c,boat');
});
test('the address keeps the filters and drops bad values', () => {
  const x = f({ city: 'GTA', from: '2027-01-03', to: '2027-01-06', guests: 6, max: 500, am: ['Wifi', 'Gym'], sort: 'low' });
  assert.deepEqual(readFilters(new URLSearchParams(filterQuery(x))), x);
  assert.equal(filterQuery(NO_FILTERS), '');
  assert.deepEqual(readFilters(new URLSearchParams('city=Mars&guests=-2&from=2027-01-06&to=2027-01-03&sort=x&am=<b>&min=1e9')), f({ from: '2027-01-06' }));
  assert.equal(activeCount(x), 6);
});
test('no match: the nearest ones, never a taken place', () => {
  assert.equal(slugs(closest(all, f({ type: 'property', guests: 12, city: 'GTA' }), new Set(['a']))), 'c,b');
  assert.deepEqual(amenityOptions(all), ['Wifi', 'Parking']);
});
test('similar places and slug lists', () => {
  assert.equal(slugs(similarTo(all[0]!, all)), 'b,c');
  assert.deepEqual(cleanSlugs('a1,a1,../x,B,loft-two'), ['a1', 'loft-two']);
});
