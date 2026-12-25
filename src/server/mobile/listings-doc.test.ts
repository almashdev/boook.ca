import assert from 'node:assert/strict';
import { test } from 'node:test';
import { businessDoc, claimDoc, editDoc, mineDoc, newDoc, postDoc } from './listings-doc.ts';
import { matchRoute } from '../../features/mobile/contract.ts';
import { screenFor } from '../../../apps/boook-native/src/nav/flows-paths.ts';
import type { Act, Block, Doc } from './staff/doc.ts';

const item = { id: 'i1', kind: 'boat', title: 'Pontoon', description: null, price_cents: 9900, price_unit: 'hour', capacity: 8, single: true, status: 'live', photos: [{ id: 'p1' }], site_photos: ['https://dock.example.test/1.jpg'], holds: [{ id: 'h1', from: '2027-01-02', to: '2027-01-02', booked: false }, { id: 'h2', from: '2027-02-02', to: '2027-02-04', booked: true }] };
const business = { id: 'b1', slug: 'dock', name: 'Dock Boats', town: 'Barrie', region: 'ON', website: null, about: null, status: 'listed', items: [item] };
const ask = { ask_id: 'a1', number: 'L-1', item: 'Pontoon', from: '2027-01-05', to: '2027-01-05', guests: 2, message: null, asked_at: '', answer: null, open: true, contact: null };
const page = { ...business, style: 'boat_rental', offers: ['wifi'], facts: { since: 1987, season: { from: 5, to: 10 } }, claimed: false, from_map: true, items: [{ ...item, photos: ['/api/supply-photo/0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f', 'https://dock.example.test/x.jpg'], photo_from: { name: 'Dock Boats', url: 'https://dock.example.test/fleet' }, from_site: false, price_seen_at: null, taken: [['2027-01-02', '2027-01-03'], ['2026-01-01', '2026-01-02']] }] };
const acts = (bs: Block[]): Act[] => bs.flatMap((b) => (b.t === 'card' ? acts(b.body) : b.t === 'form' ? [b.act] : b.t === 'acts' ? b.items : b.t === 'list' ? b.items.flatMap((i) => i.acts ?? []) : []));
const all: Doc[] = [businessDoc(page as never, '2026-12-24'), postDoc(), claimDoc('x', { ...business, claimed: false, removed: false, photos: true, photos_off: false }), claimDoc('x', null), mineDoc({ businesses: [business], requests: [ask] }), mineDoc({ businesses: [], requests: [] }), newDoc([business]), newDoc([]), editDoc(item)];

test('every button of every screen names something the app or the server knows', () => {
  const known = ['item_save', 'business_save', 'item_state', 'days_block', 'days_free', 'photo_drop', 'answer', 'claim:open', 'claim:remove', 'claim_photos', 'site_photos_off', 'upload:supply'];
  for (const a of all.flatMap((d) => acts(d.blocks))) assert.ok(known.includes(a.do) || matchRoute('POST', `/forms/${a.do.replace('form:', '')}`), a.do);
});
test('a business page shows only days still ahead, by their last taken day, and its own photos', () => {
  const s = JSON.stringify(all[0]);
  assert.match(s, /Taken: 2027-01-02"/);
  assert.match(s, /"ids":\["0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f"\]/);
});
test('the photos of its own website carry their credit and the page they stand on, and the business can remove them', () => {
  const s = JSON.stringify(all[0]);
  assert.match(s, /"t":"web_photos","urls":\[[^\]]+\],"alt":"Pontoon","credit":"Photo: Dock Boats","go":"https:\/\/dock.example.test\/fleet"/);
  assert.ok(!JSON.stringify(businessDoc({ ...page, items: [{ ...page.items[0], photo_from: null }] } as never, '2026-12-24')).includes('web_photos'));
  const claim = { ...business, claimed: false, removed: false, photos: true, photos_off: false }, names = (c: typeof claim) => acts(claimDoc('x', c).blocks).map((a) => a.do);
  assert.deepEqual(names(claim), ['claim:open', 'claim_photos', 'claim:remove']);
  assert.deepEqual(names({ ...claim, photos: false, photos_off: true }), ['claim:open', 'claim:remove']);
});
test('a booked day cannot be opened by hand', () => { assert.equal(acts(editDoc(item).blocks).filter((a) => a.do === 'days_free').length, 1); });
test('each path opens its own screen in the app', () => {
  for (const [p, s] of [['/find/b/dock', 'FlowsBusiness'], ['/claim/ab', 'FlowsClaim'], ['/account/listings', 'FlowsListings'], ['/account/listings/new', 'FlowsListingNew'], ['/account/listings/1', 'FlowsListingEdit'], ['/post-a-listing', 'FlowsPost'], ['/find/boats/on', null]] as const) assert.equal(screenFor(p), s);
});
