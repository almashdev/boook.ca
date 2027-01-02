import assert from 'node:assert/strict';
import { test } from 'node:test';
import { businessDoc, claimDoc, claimKeyDoc, claimStartDoc, claimStepsDoc, editDoc, mineDoc, newDoc, pickDoc, pickKindDoc, postDoc } from './listings-doc.ts';
import { matchRoute } from '../../features/mobile/contract.ts';
import { screenFor } from '../../../apps/boook-native/src/nav/flows-paths.ts';
import type { Act, Block, Doc } from './staff/doc.ts';

const item = { id: 'i1', kind: 'boat', title: 'Pontoon', description: null, price_cents: 9900, price_unit: 'hour', capacity: 8, single: true, status: 'live', photos: [{ id: 'p1' }], site_photos: ['https://dock.example.test/1.jpg'], holds: [{ id: 'h1', from: '2027-01-02', to: '2027-01-02', booked: false }, { id: 'h2', from: '2027-02-02', to: '2027-02-04', booked: true }] };
const business = { id: 'b1', slug: 'dock', name: 'Dock Boats', town: 'Barrie', region: 'ON', website: null, about: null, status: 'listed', items: [item] };
const ask = { ask_id: 'a1', number: 'L-1', item: 'Pontoon', from: '2027-01-05', to: '2027-01-05', guests: 2, message: null, asked_at: '', answer: null, open: true, contact: null };
const page = { ...business, since: '2026-12-01T10:00:00-05:00', claimed_at: null, answer_hours: 24, answers: null, direct: false, phone: null, checked_at: null, style: 'boat_rental', offers: ['wifi'], facts: { since: 1987, season: { from: 5, to: 10 } }, claimed: false, from_map: true, registry: false, items: [{ ...item, calendar: false, details: { rules: 'Life jackets on.' }, photos: ['/api/supply-photo/0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f', 'https://dock.example.test/x.jpg'], photo_from: { name: 'Dock Boats', url: 'https://dock.example.test/fleet' }, from_site: false, price_seen_at: null, taken: [['2027-01-02', '2027-01-03'], ['2026-01-01', '2026-01-02']] }] };
const acts = (bs: Block[]): Act[] => bs.flatMap((b) => (b.t === 'card' ? acts(b.body) : b.t === 'form' ? [b.act] : b.t === 'acts' ? b.items : b.t === 'list' ? b.items.flatMap((i) => i.acts ?? []) : []));
const view = { business: 'Dock Boats', slug: 'dock', place: 'Barrie, ON', state: 'open' as const, started: false, mail: 'p***@dock.example.test' };
const steps = { business: 'Dock Boats', slug: 'dock', place: 'Barrie, ON', website: null, email: 'pat@dock.example.test', proof: 'site_domain' as const, asks_password: false, has_password: false, step: 'details' as const, details: { business: 'Dock Boats' }, terms: { version: 1, body: 'One.\n\nTwo.', sha256: 'x' } };
const claims: Doc[] = [claimStartDoc({ ...business, claimed: false }), claimKeyDoc('k'), claimStepsDoc('s', steps, false), claimStepsDoc('s', { ...steps, step: 'terms' }, false), claimStepsDoc('s', null, false), claimDoc('x', { ...business, claimed: false, removed: false, photos: true, photos_off: false }, view), claimDoc('x', null, { ...view, state: 'again' })];
const all: Doc[] = [businessDoc(page as never, [], 'https://boook.example.test'), postDoc(), claimDoc('x', { ...business, claimed: false, removed: false, photos: true, photos_off: false }), claimDoc('x', null), mineDoc({ businesses: [business], requests: [ask] }, ''), mineDoc({ businesses: [], requests: [] }, ''), newDoc([business]), newDoc([]), editDoc(item)];

test('every button of every screen names something the app or the server knows', () => {
  const known = ['item_save', 'business_save', 'item_state', 'days_block', 'days_free', 'photo_drop', 'answer', 'claim:open', 'claim:remove', 'claim_photos', 'site_photos_off', 'upload:supply', 'go:/claim/b.dock', 'claim_step', 'claim_again', 'claim_stop', 'upload:claim'];
  for (const a of [...all, ...claims].flatMap((d) => acts(d.blocks))) assert.ok(known.includes(a.do) || matchRoute('POST', `/forms/${a.do.replace('form:', '')}`), a.do);
});
test('photos of a business\'s own website are shown only with its name', () => {
  const shown = JSON.stringify(businessDoc({ ...page, items: [{ ...page.items[0]!, photos: ['https://dock.example.test/a.jpg'], photo_from: { name: 'Dock Boats', url: 'https://dock.example.test/' } }] } as never, [], 'https://boook.example.test'));
  assert.ok(shown.includes('"urls":["https://dock.example.test/a.jpg"]') && shown.includes('"credit":"Photos: Dock Boats"'));
});
test('a business page has its own photos, the calendar in its form, a plain request and the bar', () => {
  const d = all[0]!, s = JSON.stringify(d);
  assert.match(s, /"urls":\["https:\/\/boook\.example\.test\/api\/supply-photo\/0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f","https:\/\/dock\.example\.test\/x\.jpg"\]/);
  assert.match(s, /"kind":"range"[^}]*"to":"check_out","days":true,"by":"listing","taken":\{"":\[\["2027-01-02","2027-01-03"\]/);
  for (const w of ['Request these dates', 'House rules: Life jackets on.', 'Crossed out days are taken.', 'has not written about itself yet.']) assert.ok(s.includes(w), w);
  assert.doesNotMatch(s, /Who you rent from|How booking works|Our team|does not take requests|contacts them/);
  assert.deepEqual([d.ask?.title, d.ask?.form], ['From $99 an hour', 'form:supply_request']);
  // two short steps: the dates and what the item needs first, then who is asking
  const asked = JSON.stringify(d.blocks).match(/"steps":\{"from":"(\w+)"/)?.[1], names = [...JSON.stringify(d.blocks).matchAll(/"name":"(\w+)"/g)].map((m) => m[1]);
  assert.equal(asked, 'name'); assert.ok(names.indexOf('check_in') < names.indexOf('name') && names.filter((n) => n!.startsWith('need_')).every((n) => names.indexOf(n!) < names.indexOf('name')));
});
test('of several, each has its own photos, price and calendar, and the form follows the one chosen', () => {
  const two = { ...page, claimed: true, direct: true, items: [{ ...page.items[0], calendar: true }, { ...page.items[0], id: 'i2', title: 'Canoe', price_cents: null, price_unit: null, photos: [], taken: [], calendar: false }] };
  const s = JSON.stringify(businessDoc(two as never, [], ''));
  assert.equal(s.match(/"t":"gallery"/g)?.length, 2); assert.equal(s.match(/"t":"month"/g)?.length, 2);
  assert.match(s, /Price on request/); assert.match(s, /"i2":\[\]/); assert.match(s, /Crossed out days are taken/);
});
test('the edit screen has the details of a listing with a page, says what is missing, and a car has neither', () => {
  const edit = (i: object) => JSON.stringify(editDoc({ ...item, complete: { pct: 57, missing: ['photos', 'rules', 'about'] }, details: { season: { from: 5, to: 10 }, min_hours: 3 }, ...i }));
  assert.match(edit({}), /Your page is 57% complete: add 3 photos or more\./); assert.match(edit({}), /"name":"season_from"[^}]*/); assert.match(edit({}), /"name":"min"[^}]*"value":"3"/); assert.ok(!edit({}).includes('checkin'));
  assert.match(edit({ kind: 'stay' }), /"name":"checkin"/); assert.ok(!edit({ kind: 'car', complete: null }).includes('rules'));
});
test('the photos of its own website carry their credit and the page they stand on, and the business can remove them', () => {
  const s = JSON.stringify(all[0]);
  assert.match(s, /"credit":"Photos: Dock Boats"/); assert.ok(!s.includes('dock.example.test/fleet'), 'no link to their website');
  assert.ok(!JSON.stringify(businessDoc({ ...page, items: [{ ...page.items[0], photo_from: null }] } as never, [], '')).includes('"credit"'));
  const claim = { ...business, claimed: false, removed: false, photos: true, photos_off: false }, names = (c: typeof claim) => acts(claimDoc('x', c, view).blocks).map((a) => a.do);
  assert.deepEqual(names(claim), ['claim:open', 'claim_photos', 'claim:remove', 'claim_stop']);
  assert.deepEqual(names({ ...claim, photos: false, photos_off: true }), ['claim:open', 'claim:remove', 'claim_stop']);
});
test('a claim in the app: ask, a document, details, terms', () => {
  assert.deepEqual(claims.map((d) => acts(d.blocks).map((a) => a.do).join(' ')), ['form:supply_claim', 'upload:claim', 'claim_step', 'claim_step', '', 'claim:open claim_photos claim:remove claim_stop', 'claim_again']);
  assert.match(JSON.stringify(claims[3]), /"sha256":"x"/);
  assert.ok(!JSON.stringify(claims[2]).includes('password'));
});
test('a booked day cannot be opened by hand', () => { assert.equal(acts(editDoc(item).blocks).filter((a) => a.do === 'days_free').length, 1); });
test('each path opens its own screen in the app', () => {
  for (const [p, s] of [['/find/b/dock', 'FlowsBusiness'], ['/claim/ab', 'FlowsClaim'], ['/claim/b.dock-boats', 'FlowsClaim'], ['/account/listings', 'FlowsListings'], ['/account/listings/new', 'FlowsListingNew'], ['/account/listings/1', 'FlowsListingEdit'], ['/post-a-listing', 'FlowsPost'], ['/find/boats/on', null]] as const) assert.equal(screenFor(p), s);
});
test('a pick by kind: the kinds, its form, and the page it opens with the days filled in (REQ-148)', () => {
  const k = { code: 'boat', label: 'Motor boat or sailboat', open: true, from_cents: 9900, per: 'an hour', line: 'For a day on the water', href: '/pick?kind=boat' }, none = { ...k, code: 'jet_ski', label: 'Jet ski', open: false, from_cents: null };
  const list = JSON.stringify(pickDoc([k, none]));
  assert.ok(list.includes('"go":"/pick/boat"') && list.includes('From $99 an hour') && !list.includes('/pick/jet_ski') && list.includes('Nothing available right now'));
  assert.deepEqual(acts(pickKindDoc(k).blocks).map((a) => [a.do, a.p?.kind]), [['pick', 'boat']]);
  assert.equal(acts(pickKindDoc(none).blocks).length, 1, 'none near Toronto: another place can still have one');
  const d = businessDoc(page as never, [], 'https://boook.example.test', { kind: 'boat', where: 'near', from: '2027-02-01', to: '2027-02-02', guests: '5', label: k.label, item: 'i1' }), s = JSON.stringify(d);
  assert.ok(s.includes('"value":"2027-02-01"') && s.includes('"until":"2027-02-02"') && s.includes('Our pick for') && acts(d.blocks).some((a) => a.do === 'form:supply_request' && a.p?.pick === 'boat'));
  assert.equal(screenFor('/pick'), 'FlowsPick'); assert.equal(screenFor('/pick/boat'), 'FlowsPickKind');
});
