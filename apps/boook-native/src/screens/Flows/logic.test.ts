import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_FILTERS, amenityOptions, clock12, closest, compareRows, dayRange, savedList, applyMissing, calendarDay, dayPickable, dollars, estimateCents, filterListings, gridBoard, listingFacts, monthGrid, nightsBetween, nightsOverlap, offerAction, offerTitle, requestMissing, requestWords, reviewByline, rewardsFaq, DEFAULT_RULES, signed, stillNeeded, stillNeededAnd, unsubscribeParts, tabsOf, torontoToday } from './logic.ts';
import { sessionFor } from './cardSheet.ts';
import type { Card, Listing } from '../../api-flows.ts';

const base = { check_in: '2027-03-01', check_out: '2027-03-04', guests: 2, name: 'Gina Lee', email: 'gina@example.test' };
test('the request form lists what is missing in the site\'s words and order', () => {
  assert.deepEqual(requestMissing(base, 4), []);
  assert.deepEqual(requestMissing({ ...base, check_in: '', check_out: '', name: ' ', email: 'x' }, 4), ['Check-in date', 'Check-out date', 'Full name', 'Email address']);
  assert.deepEqual(requestMissing({ ...base, check_out: '2027-03-01' }, 4), ['A check-out date after check-in']);
  assert.deepEqual(requestMissing({ ...base, guests: 6 }, 4), ['4 guests or fewer']);
  assert.equal(stillNeeded(['Full name', 'Email address']), 'Still needed: Full name, Email address.');
});
test('the apply and contact forms need a name and an email, joined with "and"', () => {
  assert.deepEqual(applyMissing({ name: '', email: '' }), ['your name', 'an email address']);
  assert.equal(stillNeededAnd(applyMissing({ name: '', email: '' })), 'Still needed: your name and an email address.');
  assert.deepEqual(applyMissing({ name: 'A', email: 'a@b.co' }), []);
});
test('money and nights match the site', () => {
  assert.equal(dollars(25000), '$250'); assert.equal(dollars(25050), '$250.50'); assert.equal(dollars(25000, true), '$250.00');
  assert.equal(signed(-1500), '-$15.00'); assert.equal(signed(1500), '$15.00');
  assert.equal(nightsBetween('2027-03-01', '2027-03-04'), 3); assert.equal(nightsBetween('2027-03-04', '2027-03-01'), 0); assert.equal(nightsBetween('', '2027-03-01'), 0);
  assert.equal(estimateCents(10000, 'night', 3, 2), 30000); assert.equal(estimateCents(10000, 'person', 3, 2), 20000); assert.equal(estimateCents(10000, 'hour', 3, 2), 10000);
  assert.ok(nightsOverlap('2027-03-01', '2027-03-04', '2027-03-03', '2027-03-06')); assert.ok(!nightsOverlap('2027-03-01', '2027-03-04', '2027-03-04', '2027-03-06'));
  assert.equal(calendarDay('2026-11-08'), 'Sun, Nov 8, 2026');
});
const mk = (slug: string, category: string, market: string, max: number, more: Partial<Card> = {}): Card => ({ slug, category, title: slug, location: market, market, description: '', price_cents: 10000, price_unit: 'night', max_guests: max, images: [], available: true, is_sample: false, bedrooms: null, beds: null, baths: null, amenities: [], ...more });
test('marketplace filters, order, closest matches and tabs', () => {
  const all = [mk('a', 'property', 'Toronto', 2, { bedrooms: 0, amenities: ['Wi-Fi'] }), mk('b', 'boat', 'GTA', 8, { price_cents: 50000 }), mk('c', 'property', 'GTA', 6, { price_cents: 20000, bedrooms: 3, amenities: ['Wi-Fi', 'Pool'] })];
  const got = (f: Partial<typeof NO_FILTERS>, taken?: Set<string>) => filterListings(all, { ...NO_FILTERS, ...f }, taken).map((l) => l.slug);
  assert.deepEqual(got({ tab: 'property' }), ['a', 'c']); assert.deepEqual(got({ city: 'GTA', guests: 7 }), ['b']); assert.deepEqual(got({ beds: 2 }), ['c']);
  assert.deepEqual(got({ min: 150, max: 300 }), ['c']); assert.deepEqual(got({ am: ['Wi-Fi', 'Pool'] }), ['c']); assert.deepEqual(got({ sort: 'high' }), ['b', 'c', 'a']);
  assert.deepEqual(got({}, new Set(['c'])), ['a', 'b']);
  assert.deepEqual(closest(all, { ...NO_FILTERS, tab: 'property', city: 'GTA', beds: 5 }).map((l) => l.slug), ['c', 'a']);
  assert.deepEqual(amenityOptions(all), ['Wi-Fi', 'Pool']);
  assert.deepEqual(tabsOf(all, [{ id: 'property', label: 'Properties' }, { id: 'vehicle', label: 'Vehicles' }]), [{ value: 'all', label: 'All' }, { value: 'property', label: 'Properties' }]);
});
test('saved places: the compare rows and the list the phone keeps', () => {
  const rows = new Map(compareRows([mk('a', 'property', 'Toronto', 2, { bedrooms: 0 }), mk('c', 'property', 'GTA', 6, { beds: 4, amenities: ['Pool'] })]));
  assert.deepEqual(rows.get('Bedrooms'), ['Studio', 'Not listed']); assert.deepEqual(rows.get('Beds'), ['Not listed', '4']); assert.deepEqual(rows.get('Pool'), ['Not listed', 'Yes']); assert.deepEqual(rows.get('Price'), ['$100 / night', '$100 / night']);
  assert.deepEqual(savedList(['loft-one', 'loft-one', '../x', 4, 'loft-two']), ['loft-one', 'loft-two']); assert.deepEqual(savedList(null), []);
  assert.ok(JSON.stringify(savedList(Array.from({ length: 60 }, (_, i) => `${'long-name-'.repeat(8)}${i}`))).length <= 1900);
});
test('dates and times read as people say them', () => {
  assert.equal(dayRange('2027-01-03', '2027-01-06'), 'Jan 3 to 6, 2027'); assert.equal(dayRange('2027-01-30', '2027-02-02'), 'Jan 30 to Feb 2, 2027'); assert.equal(dayRange('2026-12-30', '2027-01-02'), 'Dec 30, 2026 to Jan 2, 2027');
  assert.equal(clock12('16:00'), '4:00 p.m.'); assert.equal(clock12('00:30:00'), '12:30 a.m.');
});
test('the place details only list what the place has', () => {
  const l = { category: 'property', property_type_label: 'Condo', bedrooms: 2, beds: null, baths: 1, max_guests: 4, check_in_time: '16:00', check_out_time: null, monthly_price_cents: 300000 } as unknown as Listing;
  assert.deepEqual(listingFacts(l), [['Type', 'Condo'], ['Bedrooms', '2'], ['Bathrooms', '1'], ['Guests', 'Up to 4'], ['Check-in', 'From 4:00 p.m.'], ['Monthly', '$3,000 per month']]);
  assert.equal(reviewByline({ rating: 5, body: null, author: 'Ann', stayed_on: '2026-10-12', source: 'airbnb', reply: null, at: 'x' }), 'by Ann, stayed October 2026, from Airbnb');
});
test('the request page words and the offer states', () => {
  assert.deepEqual(requestWords('requested', 'We reply within 2 hours'), { title: 'We are checking the calendar', line: 'Nothing is charged at this step. We reply by email. We reply within 2 hours.' });
  assert.equal(requestWords('offered', 'x').line, 'Read the price, sign the stay agreement and pay on one page.');
  assert.equal(requestWords('unknown', null).title, 'We are checking the calendar');
  assert.equal(offerTitle({ paid: true, signed: true }), 'Your stay is confirmed'); assert.equal(offerTitle({ paid: false, signed: true }), 'One step left: payment'); assert.equal(offerTitle({ paid: false, signed: false }), 'Your offer');
  assert.equal(offerAction({ signed: false, paid: false, expired: false, status: 'sent', etransfer: null }), 'sign');
  assert.equal(offerAction({ signed: false, paid: false, expired: true, status: 'sent', etransfer: null }), 'none');
  assert.equal(offerAction({ signed: true, paid: false, expired: false, status: 'sent', etransfer: { steps: null, help: 'a' } }), 'etransfer');
  assert.equal(offerAction({ signed: true, paid: false, expired: false, status: 'sent', etransfer: null }), 'pay');
  assert.equal(offerAction({ signed: true, paid: true, expired: false, status: 'sent', etransfer: null }), 'none');
});
test('rewards sentences carry the database numbers', () => {
  const q = rewardsFaq({ ...DEFAULT_RULES, min_redeem: 750, code_days: 60 });
  assert.match(q[2]!.answer, /Turn 750 points or more into a code of your own in your account: 100 points are \$1\./);
  assert.match(q[2]!.answer, /A code lasts 60 days/);
  assert.match(q[3]!.answer, /Points end 12 months/);
});
test('guide pages: population and distance lines become figures and every sentence stays', () => {
  const b = gridBoard({ sections: [{ h: 'About Oakville', p: ['Intro.'], ul: ['Population: 213,759 people (GeoNames).', 'Toronto is about 35 km away.', 'Burlington is about under 1 km away.', 'Plain line.'] }] });
  assert.deepEqual(b[0]!.stats, [{ value: '213,759', label: 'people (GeoNames)' }]);
  assert.deepEqual(b[0]!.bars.map((x) => x.value), [35, 0.5]);
  assert.equal(b[0]!.paras.length, 5);
});
test('the date picker grid and which days can be picked', () => {
  const g = monthGrid(2027, 1); // February 2027 starts on a Monday and has 28 days
  assert.equal(g.indexOf('2027-02-01'), 1); assert.equal(g.filter(Boolean).length, 28);
  assert.ok(dayPickable('2027-02-10', '2027-02-05')); assert.ok(!dayPickable('2027-02-04', '2027-02-05'));
  assert.ok(!dayPickable('2027-02-10', '2027-02-05', [['2027-02-09', '2027-02-12']])); assert.ok(dayPickable('2027-02-12', '2027-02-05', [['2027-02-09', '2027-02-12']]));
});
test('the unsubscribe link in an email gives its two parts', () => {
  assert.deepEqual(unsubscribeParts('https://boook.ca/api/unsubscribe?e=gina%40example.test&t=abc_-1'), { e: 'gina@example.test', t: 'abc_-1' });
  assert.equal(unsubscribeParts('https://boook.ca/unsubscribe'), null);
});
test('the card sheet session: amount in dollars, the card kept for the deposit hold', () => {
  const p = { amount_cents: 123456, currency: 'CAD', kind: 'stay' as const, done: false, offer: 'o', back: null, sheet: { env: 'prod' as const, intent: 'int_1', secret: 's', currency: 'CAD', customer: 'cus_1', save: true, mode: 'auto' as const } };
  const s = sessionFor(p);
  assert.equal(s.amount, 1234.56); assert.equal(s.type, 'RecurringWithIntent'); assert.equal(s.nextTriggeredBy, 'merchant'); assert.equal(s.autoCapture, true);
  const t = sessionFor({ ...p, sheet: { ...p.sheet, save: false, customer: null, mode: 'manual' } });
  assert.equal(t.type, 'OneOff'); assert.equal('customerId' in t, false); assert.equal(t.autoCapture, false);
});

test('today is the Toronto day, also in the evening when the world clock is a day ahead', () => {
  assert.equal(torontoToday(new Date('2026-12-25T00:30:00Z')), '2026-12-24');
  assert.equal(torontoToday(new Date('2026-12-25T05:30:00Z')), '2026-12-25');
});
