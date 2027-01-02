import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mineDoc } from './listings-doc.ts';
import { pictureDoc, pictured, thumbsOf, thumbUrl } from './thumbs.ts';
import { card, list } from './staff/doc.ts';

const id = '0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f', site = 'https://boook.example.test';

test('only a public place photo becomes a row photo, as its small copy', () => {
  assert.equal(thumbUrl(`/api/photos/${id}`, site), `${site}/api/photos/${id}?small=1`);
  assert.equal(thumbUrl(`/api/photos/${id}?v=ab12`, site), `${site}/api/photos/${id}?v=ab12&small=1`);
  for (const p of [`/api/files/${id}`, `/api/staff/turnover-photo/${id}`, `/api/photos/${id}?token=x`, 'https://other.example.test/a.jpg', null]) assert.equal(thumbUrl(p, site), undefined, String(p));
  assert.equal(pictured({ image: '/private' }, undefined).image, undefined);
});
test('a staff row that names a live place gets its photo; a shared name gets none', () => {
  const t = thumbsOf([{ slug: 'loft', title: 'Loft', images: [`/api/photos/${id}`] }, { slug: 'a', title: 'Twin', images: [`/api/photos/${id}`] }, { slug: 'b', title: 'Twin', images: [] }], site);
  const rows = [{ key: '1', title: 'BK-10001, Loft' }, { key: '2', title: 'Wifi', sub: 'Loft, stay BK-10001.' }, { key: '3', title: 'BK-10002, Twin' }, { key: '4', title: 'Loft Two' }];
  const d = pictureDoc({ path: '/staff/requests', title: 'x', blocks: [card('Rows', list('', rows))] }, t);
  const got = JSON.parse(JSON.stringify(d.blocks[0])).body[0].items.map((i: { image?: string }) => Boolean(i.image));
  assert.deepEqual(got, [true, true, false, false]);
});
test('a person\'s own listing shows its photo only while it is live', () => {
  const item = (status: string) => ({ id: 'i', kind: 'boat', title: 'Pontoon', description: null, price_cents: null, price_unit: null, capacity: null, single: true, status, photos: [{ id }], holds: [] });
  const of = (status: string) => JSON.stringify(mineDoc({ businesses: [{ id: 'b', slug: 's', name: 'Dock', town: null, region: 'ON', website: null, about: null, status: 'listed', items: [item(status)] }], requests: [] }, site));
  assert.ok(of('live').includes(`"image":"${site}/api/supply-photo/${id}"`));
  assert.ok(!of('paused').includes('supply-photo'));
});
