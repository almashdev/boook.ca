import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileTotal, negativeHits } from '@almash/kit/seo';
import { bases, basePaths, gridCount, gridParts, rankedPlaces, resolve, widerPath } from './engine.ts';
import { BOOOK, HOST_ASSETS } from './defs.ts';
import { placeBySlug, placeIndex } from './places.ts';

const get = (p: string) => resolve(BOOOK, p);
/** every choice with and without an occasion, without a place: the 145,000 pages each place has too */
const heads = (): string[] => { const p = gridParts(BOOOK)[0]!; return Array.from({ length: p.count }, (_, i) => p.url(i)!).slice(BOOOK.families.length + 3); };
test('the place set loads', () => { assert.equal(placeBySlug('canada-ontario-toronto')?.feature, 'city'); });
test('a base page, a use case and a place all resolve; every other way of writing an address moves to the page', () => {
  assert.match(get('/stays/condo/2-bedroom/monthly/parking')!.page.h1, /2-bedroom condo rentals with parking for monthly stays/);
  assert.match(get('/stays/condo/2-bedroom/monthly/parking/in/canada-ontario-toronto')!.page.lead, /Greater Toronto Area/);
  assert.equal(get('/stays/condo/2-bedroom/monthly/parking/for/relocation')?.moved, undefined);
  for (const [from, to] of [['/stays/condominium/2-bedroom/for/family/in/canada-ontario-toronto', '/stays/condo/2-bedroom/for/family/in/canada-ontario-toronto'], ['/stays/condo/any-size/in/canada-ontario-toronto', '/stays/condo/in/canada-ontario-toronto'],
    ['/stays/condo/any-size/any-length/any-amenity', '/stays/condo'], ['/stays/condo/2-bedroom/in/canada', '/stays/condo/2-bedroom'], ['/for/family/in/canada', '/for/family']] as const) { assert.equal(get(from)?.moved, to); assert.equal(get(to)?.moved, undefined); }
  assert.match(JSON.stringify(get('/stays/condo')!.page.sections), /Also searched as: condominium/);
  assert.equal(get('/stays/condo/nope'), null); assert.equal(get('/stays/condo/in/nowhere-land'), null); assert.ok(get('/for/relocation'));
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
  for (const { place: n2 } of placeIndex().nearby(t, 8)) { const x = get(`/compare/areas/${t.slug}/vs/${n2.slug}`)!, y = get(`/compare/areas/${n2.slug}/vs/${t.slug}`)!; assert.equal([x.moved, y.moved].filter(Boolean).length, 1); }
});
test('every page is offered: each one stands once in the sitemap files, under its own address (almash REQ-134)', () => {
  const parts = gridParts(BOOOK), n = gridCount(BOOOK), places = rankedPlaces().length, count = (k: string) => parts.find((p) => p.name === k)!.count;
  assert.deepEqual(parts.map((p) => p.name), ['base', 'places', 'core', 'deep', 'for', 'fordeep', 'areas']); assert.equal(places, placeIndex().all.length - 1);
  assert.ok(n > 370_000_000 && n < 5_000_000_000, String(n)); assert.ok(fileTotal(parts) < 50_000);
  assert.equal(count('core') + count('deep') + count('for') + count('fordeep'), heads().length * places); assert.equal(new Set(heads()).size, heads().length);
  for (const p of parts) for (let k = 0; k <= 60; k++) {
    const u = p.url(p.name === 'base' ? BOOOK.families.length + 3 + k * 2_300 : Math.min(p.count - 1, Math.floor((p.count * k) / 60))); if (u === null) { assert.equal(p.name, 'areas'); continue; }
    const r = get(u); assert.ok(r, u); assert.equal(r.moved, undefined, u); assert.equal(r.page.canonical, u);
  }
});
test('every link of a page opens a page, never a redirect', () => {
  for (const u of ['/stays/condo', '/stays/condo/any-size/monthly/in/canada-ontario-toronto', '/boats/pontoon/up-to-6/any-trip/galley/for/family/in/canada-ontario-barrie', '/in/canada', '/in/canada-ontario', '/for/family/in/canada-ontario', '/compare/boat-types/canoe-vs-kayak/in/canada-ontario-toronto', '/host/condo/rules/in/canada-ontario-toronto', `/compare/areas/${gridParts(BOOOK).at(-1)!.url(120)!.split('/').slice(3).join('/')}`])
    for (const h of [...get(u)!.page.links.flatMap((l) => l.links.map((x) => x.href)), ...get(u)!.page.trail.map((t) => t[1] ?? '/')]) if (/^\/(stays|boats|cars|car-models|chauffeur|host|compare|for|in)\/./.test(h)) { const r = get(h); assert.ok(r, `${u}: ${h}`); assert.equal(r.moved, undefined, `${u}: ${h}`); }
});
test('sampled pages are within the SEO rules and say nothing negative', () => {
  const bases = basePaths(BOOOK); const places = ['', '/in/canada-ontario-toronto', '/in/canada-ontario', '/for/family/in/canada-ontario-mississauga'];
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
  assert.ok(get('/host/condo/earnings/in/canada-ontario-toronto'));
  assert.equal(get('/host/condo/earnings/for/family'), null);
  const city = { slug: 'france-ile-de-france-paris' }; assert.ok(!placeBySlug(city.slug));
  assert.equal(get(`/host/condo/earnings/in/${city.slug}`), null);
  const region = placeIndex().all.find((p) => p.feature === 'region' && p.country === 'CA' && p.admin1 === '01'); assert.ok(region);
  assert.ok(get(`/host/pontoon/insurance/in/${region.slug}`));
});

test('pairs that do not exist have no page and go to the wider one', () => {
  for (const [bad, to] of [['/stays/tiny-home/4-bedroom/in/canada', '/stays/tiny-home/in/canada'], ['/stays/tiny-house/4-bedroom/monthly', '/stays/tiny-home'], ['/boats/canoe/26-plus/for/family', '/boats/canoe']] as const) {
    assert.equal(get(bad), null, bad); assert.equal(widerPath(BOOOK, bad), to); assert.ok(get(to));
  }
  assert.equal(widerPath(BOOOK, '/stays/nope/2-bedroom'), null); assert.ok(get('/stays/tiny-home/1-bedroom')); assert.ok(!basePaths(BOOOK).some((b) => /^\/stays\/tiny-home\/[34]/.test(b)));
});
test('titles: unique in a place, whole words, say rental on a stay, and nothing Boook does not do (owner, Dec 24)', () => {
  const twins = placeIndex().all.filter((p) => p.name === 'Sainte-Catherine'); assert.equal(twins.length, 2); assert.equal(new Set(twins.map((p) => p.near)).size, 2);
  const longest = [...placeIndex().all].sort((a, b) => b.name.length - a.name.length)[0]!.slug;
  for (const place of ['', '/in/canada-ontario-toronto', '/in/canada-ontario-greater-sudbury', `/in/${twins[0]!.slug}`, `/in/${longest}`]) {
    const seen = new Map<string, string>(); let same = 0;
    for (const [i, b] of heads().entries()) {
      if (place && i % 3) continue; // a third of a place's pages: enough to see a clash, seconds instead of a minute
      const r = get(`${b}${place}`)!, t = r.page.title;
      assert.ok(t.length >= 20 && t.length <= 60, `${r.page.path}: ${t.length} ${t}`); if (seen.has(t)) same++; seen.set(t, r.page.path);
      assert.doesNotMatch(t, /plain guide|\b(by|the|for|with|a|an|of|to|and)( in |$)|ticket|villa|mansion|penthouse|club|\bmanage/i, r.page.path);
      if (i % 40 === 0) assert.doesNotMatch(JSON.stringify(r.page), /penthouse|mansion|\bvillas?\b|event tickets|USA|hand-picked|\bverified\b/i, r.page.path);
    }
    assert.ok(same <= seen.size / 1000, `${place}: ${same} of ${seen.size}`);
  }
  for (const b of bases(BOOOK)) if (/^\/stays\/[^/]+(\/[^/]+)?$/.test(b)) assert.match(get(b)!.page.title, /rent/i, b);
});

test('places with the same name do not share a title: the city nearby or the province says which one it is', () => {
  for (const b of ['/stays/apartment/4-bedroom', '/cars/cargo-van/hourly', '/car-models/dodge-grand-caravan/monthly', '/compare/car-models/bmw-x5-vs-chevrolet-silverado']) {
    const seen = new Set<string>(); let shared = 0;
    for (const p of rankedPlaces()) { const t = get(`${b}/in/${p.slug}`)!.page.title; if (seen.has(t)) shared++; seen.add(t); }
    assert.ok(shared <= 5, `${b}: ${shared}`);
  }
  // the same town listed twice, a few km apart: only the larger entry is a place
  assert.equal(placeIndex().all.filter((p) => p.name === 'Red Lake').length, 1);
});
