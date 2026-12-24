import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkItems, rankItems } from '@almash/kit/search';
import { GROUPS } from './groups.ts';
import { FIXED, faqId, listingItem } from './items.ts';
import { FAQ } from '../site/faq.ts';

const place = listingItem({ slug: 'loft-one', title: 'Quiet Loft', location: 'Toronto', category: 'property', price_cents: 15000, price_unit: 'night', is_sample: true, amenities: ['parking'], bedrooms: 1 });
test('every search item is a local path of a known group, once', () => { assert.deepEqual(checkItems([...FIXED, place], GROUPS), []); assert.equal(new Set(FAQ.map((q) => faqId(q.question))).size, FAQ.length); });
test('people find the page for the word they type', () => {
  const first = (q: string) => rankItems([...FIXED, place], q)[0]?.h;
  assert.equal(first('refund'), '/cancellation-policy'); assert.equal(first('wishlist'), '/saved'); assert.equal(first('sign in'), '/account'); assert.equal(first('parking toronto'), '/book/loft-one'); assert.match(first('deposit') ?? '', /^\/faq#is-there-a-damage-deposit/);
  assert.match(place.s ?? '', /^Sample listing, Toronto, \$150 per night/);
});
