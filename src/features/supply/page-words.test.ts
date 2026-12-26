import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BusinessPage, PageItem } from '../../server/supply.ts';
import { calendarWords, completeWords, detailValues, itemFacts, monthChoices, priceOfItem, timeChoices } from './page-words.ts';

const item = { id: 'i', kind: 'stay', title: 'Pine', price_cents: 9900, price_unit: 'night', price_seen_at: '2026-12-20T10:00:00-05:00', from_site: true, capacity: null, calendar: false, details: {}, taken: [] } as unknown as PageItem;
const biz = { name: 'Pine', style: 'motel', region: 'ON', town: 'Kenora', from_map: true, claimed: false, direct: false, since: '2026-12-05T10:00:00-05:00', claimed_at: null, answer_hours: 24, answers: null, facts: { checkin: '15:00', season: { from: 5, to: 10 }, max_people: 6 }, items: [item] } as unknown as BusinessPage;

test('a price is a starting price, and nothing says to ask the business', () => {
  assert.deepEqual(priceOfItem(item), { price: 'From $99 a night', note: 'Starting price.' });
  assert.deepEqual(priceOfItem({ ...item, price_cents: null }), { price: 'Price on request', note: 'We send it after your request.' });
});
test('what the owner states wins over the website', () => {
  const own = itemFacts(biz, { ...item, capacity: 4, details: { checkin: '16:00', year_round: true, rules: 'Quiet.' } });
  assert.deepEqual(own, [['Takes', 'Up to 4 people'], ['Check-in', 'From 4 pm'], ['Open', 'All year']]);
});
test('the calendar says what to do', () => {
  assert.equal(calendarWords(item), 'Pick your dates.');
  assert.equal(calendarWords({ ...item, taken: [['2026-12-28', '2026-12-30']], details: { season: { from: 5, to: 10 } } }), 'Open May to October only. Crossed out days are taken.');
});
test('the owner reads the first missing thing, and the form shows what is saved', () => {
  assert.equal(completeWords({ pct: 86, missing: ['times'] }, 'stay'), 'Your page is 86% complete: add the check-in and check-out times');
  assert.match(completeWords({ pct: 100, missing: [] }, 'stay'), /complete/);
  assert.deepEqual(detailValues({ year_round: true, min_nights: 2 }), { checkin: '', checkout: '', min: '2', season_from: '1', season_to: '12', rules: '' });
  assert.ok(timeChoices('15:15').some(([v, l]) => v === '15:15' && l === '3:15 p.m.')); assert.equal(monthChoices().at(-1)![1], 'December');
});
