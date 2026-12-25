import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorldPlaces } from '@almash/kit/world-places';
import { retiredPath, checkRedirects } from '@almash/kit/src/seo/removed-pages.ts';
import { dir, placeIndex } from './places.ts';
import { BOOOK } from './defs.ts';
import { resolve } from './engine.ts';
import { movedTo, retiredSlug } from './retired.ts';

// REQ-029 / platform REQ-101: a place the grid cut answers one permanent redirect to its nearest served place, never a chain.
const rows = loadWorldPlaces(dir()).all();
const served = (s: string) => placeIndex().bySlug.has(s);

test('a Canadian neighbourhood outside the grid goes to a served place, a foreign town to Canada', () => {
  const town = rows.find((r) => r.country === 'CA' && r.feature === 'neighbourhood' && !served(r.slug))!;
  const to = retiredSlug(town.slug)!;
  assert.ok(served(to), `${town.slug} -> ${to}`);
  assert.equal(retiredSlug('france-new-aquitaine-blaye'), 'canada');
});

test('served places and unknown slugs are not redirected, and a redirect is never a chain', () => {
  for (const s of ['canada', 'canada-ontario', 'canada-ontario-toronto', 'not-a-place-at-all']) assert.equal(retiredSlug(s), null, s);
  const cut = rows.filter((r) => !served(r.slug)).slice(0, 2000);
  const map: Record<string, string> = {};
  for (const r of cut) { const p = `/in/${r.slug}`; const to = retiredPath(p, retiredSlug); if (to) map[p] = to; }
  assert.ok(Object.keys(map).length > 1000);
  assert.deepEqual(checkRedirects(map, (t) => served(t.split('/').pop()!)), []);
});

test('what Boook stopped doing goes in one step to a page that is there', () => {
  const T = '/in/canada-ontario-toronto';
  const want: Record<string, string> = {
    '/stays/penthouse': '/stays/condo', [`/stays/villa/3-bedroom${T}`]: `/stays/house/3-bedroom${T}`, [`/stays/mansion/7-bedroom-plus/monthly${T}`]: `/stays/house/any-size/monthly${T}`,
    [`/tickets/concerts${T}`]: T, '/tickets/concerts/for/family': '/book'
  };
  for (const [from, to] of Object.entries(want)) assert.equal(movedTo(from), to, from);
  for (const from of ['/tickets', '/tickets/sports/in/france-ile-de-france-paris', '/manage/short-term', `/manage/listing${T}`, '/host/penthouse/earnings', `/stays/estate${T}/`, '/compare/event-types/concerts-vs-sports', '/stays/house/6-bedroom/weekly/pool/for/family']) {
    const to = movedTo(from); if (to === null) { assert.match(from, /^\/(tickets|manage)/, from); continue; }   // the tree's own fallback answers it (routes.ts goneTree)
    const path = to.split('?')[0]!;
    assert.ok(['/book', '/compare', '/host', '/list-your-property', '/in'].includes(path) || resolve(BOOOK, path), `${from} -> ${to}`);
  }
});
