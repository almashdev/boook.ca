import { test } from 'node:test';
import assert from 'node:assert/strict';
import { negativeHits } from '@almash/kit/seo';
import { addressable, basePaths, coreCount, coreFiles, coreUrl, resolve, CORE_FILE } from './engine.ts';
import { BOOOK, HOST_ASSETS } from './defs.ts';
import { placeBySlug, placeIndex } from './places.ts';

const get = (p: string) => resolve(BOOOK, p);
test('the place set loads and Toronto passes the facts gate', () => {
  const t = placeBySlug('canada-ontario-toronto'); assert.ok(t); assert.equal(t.feature, 'city');
  assert.ok(placeIndex().coreSet.has('canada-ontario-toronto'));
});
test('a base page, a use case, a synonym and a place all resolve; the base page is indexable', () => {
  const base = get('/stays/condo/2-bedroom/monthly/parking'); assert.ok(base); assert.equal(base.index, true);
  assert.match(base.page.h1, /2-bedroom condos with parking for monthly stays/);
  const inTo = get('/stays/condo/2-bedroom/monthly/parking/in/canada-ontario-toronto'); assert.ok(inTo); assert.equal(inTo.index, true);
  assert.match(inTo.page.lead, /Greater Toronto Area/);
  assert.equal(get('/stays/condo/2-bedroom/monthly/parking/for/relocation')?.index, false);
  const alias = get('/stays/condominium/2-bedroom/monthly/parking'); assert.ok(alias); assert.equal(alias.index, false);
  assert.equal(get('/stays/condo/nope'), null); assert.equal(get('/stays/condo/in/nowhere-land'), null); assert.equal(get('/for/relocation')?.index, true);
});
test('a place outside the service says coming soon and is still served', () => {
  const r = get('/stays/house/any-size/any-length/any-amenity/in/canada-ontario-toronto'); assert.ok(r);
  const far = placeIndex().all.find((p) => p.feature === 'city' && p.country === 'FR'); assert.ok(far);
  const f = get(`/stays/house/in/${far.slug}`); assert.ok(f); assert.equal(f.index, false); assert.match(f.page.lead, /coming soon/);
});
test('comparisons and area pairs', () => {
  assert.ok(get('/compare/stay-options/monthly-rental-vs-hotel-stay') === null); // pairs are in slug order
  assert.ok(get('/compare/stay-options/monthly-rental-vs-nightly-rental'));
  const t = placeBySlug('canada-ontario-toronto')!; const n = placeIndex().nearby(t, 8)[0]!.place;
  assert.ok(get(`/compare/areas/${t.slug}/vs/${n.slug}`)); assert.equal(get(`/compare/areas/${t.slug}/vs/canada-ontario-sudbury`), null);
});
test('counts: arithmetic, file split, and the i-th address resolves', () => {
  const a = addressable(BOOOK); assert.ok(a.total > 100_000_000_000 && a.total < 490_000_000_000, `total ${a.total}`);
  assert.equal(coreFiles(BOOOK), Math.ceil(coreCount(BOOOK) / CORE_FILE));
  for (const i of [0, 1, coreCount(BOOOK) - 1, 123_456]) { const r = get(coreUrl(BOOOK, i)); assert.ok(r, coreUrl(BOOOK, i)); assert.equal(r.index, true, coreUrl(BOOOK, i)); }
  console.log('addressable', a, 'files', coreFiles(BOOOK));
});
test('sampled pages are within the SEO rules and say nothing negative', () => {
  const bases = basePaths(BOOOK); const places = ['', '/in/canada-ontario-toronto', '/in/canada', '/for/family/in/canada-ontario-mississauga'];
  const titles = new Set<string>();
  for (let i = 0; i < bases.length; i += 17) for (const pl of places) {
    const path = pl.startsWith('/for') ? bases[i]!.startsWith('/for/') || bases[i]!.startsWith('/host') ? bases[i]! : `${bases[i]}${pl}` : `${bases[i]}${pl}`;
    const r = get(path); assert.ok(r, path); const g = r.page;
    assert.ok(g.title.length >= 20 && g.title.length <= 52, `${path}: title ${g.title.length} ${g.title}`);
    assert.ok(g.description.length >= 70 && g.description.length <= 160, `${path}: description ${g.description.length}`);
    assert.deepEqual(negativeHits(JSON.stringify([g.lead, g.sections, g.faqs])), [], path);
    assert.ok(!new RegExp(String.fromCharCode(91, 0x2014, 0x2013, 93)).test(JSON.stringify(g)), `${path}: dash`);
    titles.add(`${g.title}|${path}`);
  }
});

test('the host family: owners of every asset, no occasions, only Canada and regions, no clash of slugs', () => {
  const slugs = HOST_ASSETS.map((a) => a.slug); assert.equal(new Set(slugs).size, slugs.length); assert.equal(slugs.length, 58);
  assert.ok(get('/host/condo/earnings/in/canada-ontario-toronto')?.index);
  assert.equal(get('/host/condo/earnings/for/family'), null);
  const city = placeIndex().all.find((p) => p.feature === 'city' && p.country === 'FR'); assert.ok(city);
  assert.equal(get(`/host/condo/earnings/in/${city.slug}`), null);
  const region = placeIndex().all.find((p) => p.feature === 'region' && p.country === 'FR'); assert.ok(region);
  assert.ok(get(`/host/pontoon/insurance/in/${region.slug}`));
});
