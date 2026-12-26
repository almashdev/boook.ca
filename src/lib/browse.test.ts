import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ask, filtersOf, homeWord, nounOf, readBrowse, typeOfOwn, type Found, carFacts } from './browse.ts';

const read = (q: string) => readBrowse(new URLSearchParams(q));
const found = (o: Partial<Found<unknown>> = {}): Found<unknown> => ({ total: 0, all: 0, taken: 0, items: [], type: { car: 5, stay: 9 }, region: { ON: 12, QC: 2 }, near: 7, towns: [{ slug: 'barrie', town: 'Barrie', n: 3 }], home: { condo: 2, motel: 4, suv: 3 }, beds: { 1: 4, 2: 2 }, guests: { 2: 9 }, has: { hot_tub: 2 }, photo: 3, untold: { home: 1, beds: 6, guests: 4, price: 8 }, ...o });
const by = (q: string, o?: Partial<Found<unknown>>) => new Map(filtersOf(read(q), found(o), '2026-12-25').map((f) => [f.key, f]));

test('the address keeps what can be picked and drops the rest', () => {
  assert.deepEqual(read('type=stay&where=ON&town=barrie&home=condo&home=house&beds=2&open=beds&sort=low&page=2'), { type: 'stay', where: 'ON', town: 'barrie', home: 'condo,house', beds: '2', open: 'beds', sort: 'low', page: '2' });
  assert.deepEqual(read('type=rocket&where=Mars&town=barrie&guests=-1&min=abc&from=2027-02-30x&sort=x&open=drop&q=<script>'), { q: 'script' });
  assert.deepEqual(read('from=2027-01-06&to=2027-01-03&min=300&max=200'), { from: '2027-01-06', min: '300' });
});
test('a filter that has no sense in a category is not asked', () => {
  assert.deepEqual(read('type=boat&home=condo&beds=2&has=pontoon'), { type: 'boat', has: 'pontoon' });
  assert.deepEqual(read('type=car&home=suv&beds=2'), { type: 'car', home: 'suv' });
  assert.deepEqual(read('has=hot_tub'), {});
  assert.equal(by('type=boat').has('beds'), false); assert.equal(by('type=car').has('beds'), false); assert.equal(by('').has('beds'), true);
});
test('the database gets lists and a page', () => {
  const a = ask(read('where=near&home=condo,house&page=3'), 24);
  assert.deepEqual([a.near, a.region, a.home, a.page, a.size], [true, '', ['condo', 'house'], 3, 24]);
});
test('the filters carry counts, words and how many never said', () => {
  const f = by('');
  assert.deepEqual(f.get('type')!.kind === 'one' && (f.get('type') as { options: Array<{ n?: number }> }).options.map((o) => o.n), [5, 0, 0, 9, 0]);
  const home = f.get('home') as { options: Array<{ label: string }>; untold?: number };
  assert.deepEqual(home.options.map((o) => o.label), ['Motel', 'Condo or apartment']); assert.equal(home.untold, 1);   // a kind of car is not a type of stay
  assert.equal((f.get('beds') as { untold?: number }).untold, 6);
  assert.equal(f.has('town'), false); assert.equal(by('where=ON').has('town'), true);
});
test('a chosen value with nothing left behind it can still be taken off', () => {
  const t = by('where=ON&town=moose-factory').get('town') as { options: Array<{ value: string; label: string; n?: number }> };
  assert.deepEqual(t.options.at(-1), { value: 'moose-factory', label: 'moose factory', n: 0 });
});
test('words', () => {
  assert.equal(homeWord('suv'), 'SUV'); assert.equal(homeWord('bed_and_breakfast'), 'Bed and breakfast');
  assert.deepEqual(nounOf({ type: 'car' }), ['car', 'cars']); assert.equal(typeOfOwn('club'), null); assert.equal(typeOfOwn('property'), 'stay');
});

test('a car of the feed gets plain words for its body, gearbox and fuel', () => {
  assert.deepEqual(carFacts({ class: 'luxury', body_style: 'Sport Utility Vehicle [SUV]/Multipurpose Vehicle [MPV]', transmission: 'Automatic (dual-clutch)', fuel: 'gasoline' }), { homes: ['suv', 'luxury'], has: ['automatic', 'gas'] });
  assert.deepEqual(carFacts({ class: 'suv', body_style: null, transmission: null, fuel: 'electric' }), { homes: ['suv'], has: ['electric'] });
});

test('strange values in the address are dropped or shown as plain words', () => {
  assert.equal(readBrowse({ from: '2026-02-31', to: '2026-03-05' }).from, undefined);
  assert.equal(readBrowse({ where: 'constructor' }).where, undefined);
  assert.equal(typeof homeWord('constructor'), 'string');
});

test('the order is the kit\'s own, letter for letter: a change is made there, for every site', () => {
  const rule = readFileSync(new URL('../../node_modules/@almash/kit/src/sql/feed-order.sql.tmpl', import.meta.url), 'utf8'), ours = readFileSync(new URL('../../db/migrations/0236_feed_order.sql', import.meta.url), 'utf8');
  assert.ok(ours.includes(rule.slice(rule.indexOf('create function app.feed_score')).trim()));
});
