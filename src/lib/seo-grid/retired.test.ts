import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorldPlaces } from '@almash/kit/world-places';
import { retiredPath, checkRedirects } from '@almash/kit/src/seo/removed-pages.ts';
import { dir, placeIndex } from './places.ts';
import { retiredSlug } from './retired.ts';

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
