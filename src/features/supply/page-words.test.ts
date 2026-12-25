import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BusinessPage, PageItem } from '../../server/supply.ts';
import { bookingSteps, calendarWords, completeWords, detailValues, hostRows, itemFacts, monthChoices, priceOfItem, timeChoices } from './page-words.ts';

const item = { id: 'i', kind: 'stay', title: 'Pine', price_cents: 9900, price_unit: 'night', price_seen_at: '2026-12-20T10:00:00-05:00', from_site: true, capacity: null, calendar: false, details: {}, taken: [] } as unknown as PageItem;
const biz = { name: 'Pine', style: 'motel', region: 'ON', town: 'Kenora', from_map: true, claimed: false, direct: false, since: '2026-12-05T10:00:00-05:00', claimed_at: null, answer_hours: 24, answers: null, facts: { checkin: '15:00', season: { from: 5, to: 10 }, max_people: 6 }, items: [item] } as unknown as BusinessPage;

test('a price says where and when it was seen; without one the page says to ask', () => {
  assert.deepEqual(priceOfItem(biz, item), { price: 'From $99 a night', note: 'Seen on their own website on Dec 20, 2026. They confirm it for your dates.' });
  assert.match(priceOfItem(biz, { ...item, from_site: false }).note, /^Stated by them on Dec 20/);
  assert.equal(priceOfItem(biz, { ...item, price_cents: null }).price, 'Ask for the price');
});
test('what the owner states wins over the website', () => {
  const own = itemFacts(biz, { ...item, capacity: 4, details: { checkin: '16:00', year_round: true, rules: 'Quiet.' } });
  assert.deepEqual(own, [['Takes', 'Up to 4 people'], ['Check-in', 'From 4 pm'], ['Open', 'All year']]);
});
test('a calendar we do not know claims nothing', () => {
  assert.match(calendarWords(biz, item), /^We do not know which days are free/);
  assert.match(calendarWords({ ...biz, claimed: true }, { ...item, calendar: true }), /keeps this calendar\. No day is closed now/);
  assert.match(calendarWords(biz, { ...item, details: { season: { from: 5, to: 10 } } }), /^Open May to October only\. We do not know/);
});
test('who you rent from: what they did here, and how they answer only from real answers', () => {
  const rows = (b: object) => Object.fromEntries(hostRows({ ...biz, ...b }));
  assert.match(rows({})['On BOOOK']!, /public facts in December 2026\. They do not manage it yet/); assert.match(rows({})['How they answer']!, /Our team contacts them/);
  assert.match(rows({ claimed: true, direct: true, claimed_at: '2026-12-10', answers: { n: 5, hours: 1 } })['How they answer']!, /in about 1 hour \(their last 5/);
  assert.equal(rows({ from_map: false, claimed: true })['On BOOOK'], 'Listed by them in December 2026');
  assert.equal(bookingSteps(biz).length, 3);
});
test('the owner reads the first missing thing, and the form shows what is saved', () => {
  assert.equal(completeWords({ pct: 86, missing: ['times'] }, 'stay'), 'Your page is 86% complete: add the check-in and check-out times');
  assert.match(completeWords({ pct: 100, missing: [] }, 'stay'), /complete/);
  assert.deepEqual(detailValues({ year_round: true, min_nights: 2 }), { checkin: '', checkout: '', min: '2', season_from: '1', season_to: '12', rules: '' });
  assert.ok(timeChoices('15:15').some(([v, l]) => v === '15:15' && l === '3:15 p.m.')); assert.equal(monthChoices().at(-1)![1], 'December');
});
