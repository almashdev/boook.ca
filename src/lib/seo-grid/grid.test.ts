import { test } from 'node:test';
import assert from 'node:assert/strict';
import { negativeHits } from '@almash/kit/seo';
import { addressable, basePaths, coreBases, coreCount, coreFiles, coreUrl, resolve, widerPath, CORE_FILE } from './engine.ts';
import { BOOOK, HOST_ASSETS } from './defs.ts';
import { placeBySlug, placeIndex } from './places.ts';

const get = (p: string) => resolve(BOOOK, p);
test('the place set loads and Toronto passes the facts gate', () => {
  const t = placeBySlug('canada-ontario-toronto'); assert.ok(t); assert.equal(t.feature, 'city');
  assert.ok(placeIndex().coreSet.has('canada-ontario-toronto'));
});
test('a base page, a use case, a synonym and a place all resolve; the base page is indexable', () => {
  const base = get('/stays/condo/2-bedroom/monthly/parking'); assert.ok(base); assert.equal(base.index, true);
  assert.match(base.page.h1, /2-bedroom condo rentals with parking for monthly stays/);
  const inTo = get('/stays/condo/2-bedroom/monthly/parking/in/canada-ontario-toronto'); assert.ok(inTo); assert.equal(inTo.index, false);   // served and linked; in a place only a one-choice page is offered to search (REQ-112)
  assert.equal(get('/stays/condo/in/canada-ontario-toronto')?.index, true); assert.equal(get('/stays/condo/2-bedroom/in/canada-ontario-toronto')?.index, false);
  assert.match(inTo.page.lead, /Greater Toronto Area/);
  assert.equal(get('/stays/condo/2-bedroom/monthly/parking/for/relocation')?.index, false);
  const alias = get('/stays/condominium/2-bedroom/monthly/parking'); assert.ok(alias); assert.equal(alias.index, false);
  assert.equal(get('/stays/condo/nope'), null); assert.equal(get('/stays/condo/in/nowhere-land'), null); assert.equal(get('/for/relocation')?.index, true);
});
test('a place outside the service says coming soon and is still served', () => {
  const r = get('/stays/house/any-size/any-length/any-amenity/in/canada-ontario-toronto'); assert.ok(r);
  const far = placeIndex().all.find((p) => p.feature === 'city' && p.admin1 !== '08'); assert.ok(far);
  const f = get(`/stays/house/in/${far.slug}`); assert.ok(f); assert.match(f.page.lead, /coming soon/);
});
test('comparisons and area pairs', () => {
  assert.ok(get('/compare/stay-options/monthly-rental-vs-hotel-stay') === null); // pairs are in slug order
  assert.ok(get('/compare/stay-options/monthly-rental-vs-nightly-rental'));
  for (const g of BOOOK.compare) { const [a, b] = g.items.map((i) => i.slug).sort(); // every "More comparisons" link opens a page
    for (const l of get(`/compare/${g.slug}/${a}-vs-${b}`)!.page.links.flatMap((x) => x.links)) if (l.href.startsWith('/compare/')) assert.ok(get(l.href), l.href); }
  const t = placeBySlug('canada-ontario-toronto')!; const n = placeIndex().nearby(t, 8)[0]!.place;
  assert.ok(get(`/compare/areas/${t.slug}/vs/${n.slug}`)); assert.equal(get(`/compare/areas/${t.slug}/vs/canada-ontario-sudbury`), null);
});
test('counts: arithmetic, file split, and the i-th address resolves', () => {
  const a = addressable(BOOOK); assert.ok(a.total > 1_500_000_000 && a.total < 5_000_000_000, `total ${a.total}`);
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
    assert.ok(g.title.length >= 20 && g.title.length <= 60, `${path}: title ${g.title.length} ${g.title}`);
    assert.ok(g.description.length >= 70 && g.description.length <= 160, `${path}: description ${g.description.length}`);
    assert.deepEqual(negativeHits(JSON.stringify([g.lead, g.sections, g.faqs])), [], path);
    assert.ok(!new RegExp(String.fromCharCode(91, 0x2014, 0x2013, 93)).test(JSON.stringify(g)), `${path}: dash`);
    titles.add(`${g.title}|${path}`);
  }
});

test('the host family: owners of every asset, no occasions, only Canada and regions, no clash of slugs', () => {
  const slugs = HOST_ASSETS.map((a) => a.slug); assert.equal(new Set(slugs).size, slugs.length); assert.equal(slugs.length, 43);
  assert.ok(get('/host/condo/in/canada-ontario-toronto')?.index);
  assert.equal(get('/host/condo/earnings/for/family'), null);
  const city = { slug: 'france-ile-de-france-paris' }; assert.ok(!placeBySlug(city.slug));
  assert.equal(get(`/host/condo/earnings/in/${city.slug}`), null);
  const region = placeIndex().all.find((p) => p.feature === 'region' && p.country === 'CA' && p.admin1 === '01'); assert.ok(region);
  assert.ok(get(`/host/pontoon/insurance/in/${region.slug}`));
});

test('a title keeps the choice the page is about, and one page is not in the index twice', () => {
  for (const place of ['canada-ontario-toronto', 'canada-ontario-mississauga', 'canada']) {
    const seen = new Map<string, string>();
    for (const b of coreBases(BOOOK)) {
      const r = get(`${b}/in/${place}`)!; if (!r.index) continue;
      assert.doesNotMatch(r.page.title, /\b(by|the|for|with|a|an|of|to) in /, r.page.path);
      assert.equal(seen.get(r.page.title), undefined, `${b} and ${seen.get(r.page.title)}: ${r.page.title}`); seen.set(r.page.title, b);
    }
  }
  const any = get('/stays/condo/any-size/in/canada-ontario-toronto')!; assert.equal(any.index, false); assert.equal(any.page.canonical, '/stays/condo/in/canada-ontario-toronto');
});
test('pairs that do not exist have no page and go to the wider one; the page and the sitemap share one gate', () => {
  for (const [bad, to] of [['/stays/tiny-home/4-bedroom/in/canada', '/stays/tiny-home/in/canada'], ['/stays/tiny-house/4-bedroom/monthly', '/stays/tiny-home'], ['/boats/canoe/26-plus/for/family', '/boats/canoe']] as const) {
    assert.equal(get(bad), null, bad); assert.equal(widerPath(BOOOK, bad), to); assert.ok(get(to));
  }
  assert.equal(widerPath(BOOOK, '/stays/nope/2-bedroom'), null); assert.ok(get('/stays/tiny-home/1-bedroom')); assert.ok(!basePaths(BOOOK).some((b) => /^\/stays\/tiny-home\/[34]/.test(b)));
  assert.equal(get('/stays/condo/2-bedroom/in/canada')?.index, false); assert.equal(get('/stays/condo/in/canada')?.index, false); assert.equal(get('/stays/condo/in/canada')?.page.canonical, '/stays/condo'); assert.equal(get('/stays/condo')?.index, true); assert.equal(get('/stays/condo/2-bedroom/in/canada-ontario-toronto')?.index, false);
  const n = coreCount(BOOOK); for (let i = 0; i < n; i += 40_009) { const r = get(coreUrl(BOOOK, i)); assert.equal(r?.index, true, coreUrl(BOOOK, i)); assert.equal(r.page.canonical, coreUrl(BOOOK, i)); }
});
test('titles: unique, whole words, say rental on a stay, and nothing Boook does not do (owner, Dec 24)', () => {
  const seen = new Map<string, string>();
  for (const place of ['', '/in/canada-ontario-toronto', '/in/canada-ontario-greater-sudbury']) for (const b of coreBases(BOOOK)) {
    if (place && b.split('/').length !== 3) continue;
    const r = get(`${b}${place}`)!; assert.equal(r.index, !(place && b.startsWith('/for/')), r.page.path);   // an occasion says the same in every town (REQ-112)
    const t = r.page.title;
    assert.ok(t.length >= 20 && t.length <= 60, `${r.page.path}: ${t.length} ${t}`);
    assert.equal(seen.get(t), undefined, `${r.page.path} and ${seen.get(t)}: ${t}`); seen.set(t, r.page.path);
    assert.doesNotMatch(t, /plain guide|\b(by|the|for|with|a|an|of|to|and)( in |$)|ticket|villa|mansion|penthouse|club|\bmanage/i, r.page.path);
    if (b.startsWith('/stays/')) assert.match(t, /rent/i, r.page.path);
    assert.doesNotMatch(JSON.stringify(r.page), /penthouse|mansion|\bvillas?\b|event tickets|USA|hand-picked|\bverified\b/i, r.page.path);
  }
  assert.ok(seen.size > 1000);
});

test('places with the same name do not share a title: the city nearby or the province says which one it is', () => {
  const core = placeIndex().core.map((p) => p.slug); let pages = 0, shared = 0;
  for (const b of ['/stays/apartment', '/cars/cargo-van', '/car-models/dodge-grand-caravan', '/boats/pontoon']) {
    const seen = new Set<string>();
    for (const p of core) { const r = get(`${b}/in/${p}`); if (!r?.index) continue; pages++; if (seen.has(r.page.title)) shared++; seen.add(r.page.title); assert.ok(r.page.title.length <= 60, r.page.title); }
  }
  assert.ok(pages > 8_000 && shared <= pages / 1000, `${shared} of ${pages}`);
  const two = placeIndex().core.filter((p) => p.name === 'Sainte-Catherine'); assert.equal(two.length, 2); assert.equal(new Set(two.map((p) => p.near)).size, 2);
  assert.match(get(`/car-models/ford-escape/in/${two[0]!.slug}`)!.page.title, /^Ford Escape rentals in Sainte-Catherine near /);
  // the same town listed twice, a few km apart: only the larger entry is indexed
  assert.equal(placeIndex().core.filter((p) => p.name === 'Red Lake').length, 1);
});
