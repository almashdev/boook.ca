import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@almash/kit/native-app/api-core';
import { createFlowsApi } from './api-flows.ts';
import { FLOW_PATHS, screenFor } from './nav/flows-paths.ts';

function setup(answer: unknown = { ok: true, data: {} }) {
  const seen: Array<{ url: string; method: string; headers: Record<string, string>; body?: string }> = [];
  const f = async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => { seen.push({ url, ...init }); return { status: 200, json: async () => answer }; };
  return { seen, api: createFlowsApi(createClient('https://boook.ca/api/m/v1', 3, 'x-boook-build', async () => null, f as never)) };
}
test('calls go to the flows routes with the build and no token for guests', async () => {
  const { seen, api } = setup();
  await api.listing('hotel-1'); await api.quote('hotel-1', '2027-03-01', '2027-03-04', 2); await api.offer('a'.repeat(40), 'etransfer');
  assert.equal(seen[0]!.url, 'https://boook.ca/api/m/v1/book/hotel-1');
  assert.equal(seen[1]!.url, 'https://boook.ca/api/m/v1/book/hotel-1/quote?check_in=2027-03-01&check_out=2027-03-04&guests=2');
  assert.equal(seen[2]!.url, `https://boook.ca/api/m/v1/offers/${'a'.repeat(40)}?pay=etransfer`);
  assert.equal(seen[0]!.headers['x-boook-build'], '3'); assert.equal(seen[0]!.headers.authorization, undefined);
});
test('a signing posts the name, the tick and the strokes, and ids are encoded', async () => {
  const { seen, api } = setup();
  await api.sign('t'.repeat(40), { name: 'Gina', agree: true, strokes: [[[0.1, 0.2], [0.3, 0.4]]] });
  assert.equal(seen[0]!.method, 'POST'); assert.equal(seen[0]!.url.endsWith(`/offers/${'t'.repeat(40)}/sign`), true);
  assert.deepEqual(JSON.parse(seen[0]!.body!), { name: 'Gina', agree: true, strokes: [[[0.1, 0.2], [0.3, 0.4]]] });
  await api.listing('../x'); assert.ok(seen[1]!.url.endsWith('/book/..%2Fx'));
});
test('card payment calls carry the offer or the tip address', async () => {
  const { seen, api } = setup();
  await api.cardPay('id1', { offer: 'o'.repeat(40) }); await api.cardPay('id1', { back: '/account/stays/BK-10001' }); await api.settle('id1');
  assert.ok(seen[0]!.url.endsWith(`/pay/card/id1?offer=${'o'.repeat(40)}`));
  assert.ok(seen[1]!.url.endsWith('/pay/card/id1?back=%2Faccount%2Fstays%2FBK-10001'));
  assert.equal(seen[2]!.method, 'POST');
});
test('saved places, open dates and the date alert', async () => {
  const { seen, api } = setup();
  await api.savedCards(['loft-one', 'loft-two']); await api.takenBetween('2027-03-01', '2027-03-04'); await api.dateWatch('loft-one', '2027-03-01', '2027-03-04', 'gina@example.test'); await api.saveOnAccount({ add: ['loft-one'] });
  assert.ok(seen[0]!.url.endsWith('/saved?s=loft-one%2Cloft-two')); assert.ok(seen[1]!.url.endsWith('/open-dates?from=2027-03-01&to=2027-03-04'));
  assert.deepEqual(JSON.parse(seen[2]!.body!), { listing: 'loft-one', check_in: '2027-03-01', check_out: '2027-03-04', email: 'gina@example.test' }); assert.equal(seen[3]!.method, 'POST');
});
test('an offline phone gets the words, not a crash', async () => {
  const api = createFlowsApi(createClient('https://x', 1, 'x-boook-build', async () => null, (async () => { throw new Error('off'); }) as never));
  const r = await api.book();
  assert.equal(r.ok, false); if (!r.ok) assert.equal(r.code, 'offline');
});
test('every flows path opens the right screen', () => {
  assert.equal(screenFor('/book'), 'FlowsBook'); assert.equal(screenFor('/book/hotel-1'), 'FlowsPlace'); assert.equal(screenFor('/saved?s=loft-one'), 'FlowsSaved');
  assert.equal(screenFor(`/offer/${'a'.repeat(40)}?paid=1`), 'FlowsOffer'); assert.equal(screenFor('/pay/card/abc?offer=x'), 'FlowsPayCard');
  assert.equal(screenFor('/manage'), 'FlowsManageHub'); assert.equal(screenFor('/manage/short-term'), 'FlowsManage1'); assert.equal(screenFor('/manage/a/b/c'), 'FlowsManage3');
  assert.equal(screenFor('/api/unsubscribe?e=a&t=b'), 'FlowsUnsubscribeLink'); assert.equal(screenFor('/owner/agreements/xyz'), 'FlowsAgreement');
  assert.equal(screenFor('/account/stays/BK-10001'), null);
  assert.equal(new Set(Object.values(FLOW_PATHS)).size, Object.keys(FLOW_PATHS).length);
});
