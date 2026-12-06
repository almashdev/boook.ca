import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCtx, placeBoard } from '@almash/kit/place-data';
import { placeBySlug, placeIndex } from '../../lib/seo-grid/places.ts';
import { BOOOK_BLOCKS } from '../../lib/seo-grid/blocks.ts';

test('a place gets the cards that have real, cited data and every card names its source', () => {
  const t = placeBySlug('canada-ontario-toronto')!; assert.ok(t);
  const ref = (p: typeof t) => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, kind: p.feature, parent: p.parent });
  const { sections, sources } = placeBoard(makeCtx(ref(t), placeIndex().nearby(t, 12).map((n) => ref(n.place))), BOOOK_BLOCKS);
  assert.ok(sections.some((s) => s.id === 'daylight') && sections.some((s) => s.id === 'nearby'));
  assert.ok(sources.length >= 1 && sources.every((s) => s.name && s.url));
});
