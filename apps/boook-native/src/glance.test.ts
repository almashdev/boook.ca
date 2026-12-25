import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookOf } from '@almash/kit/glance';
import { quickItems } from '@almash/kit/native-app/glance';
import { LOOK } from '../../../src/features/mobile/glance-view.ts';
import { BRAND } from './brand.ts';
import { routeFor } from './nav/routes.ts';
import { netFetch, onSent } from './net.ts';
import { changesGlance, QUICK, quickRoles } from './quick.ts';

const pages = JSON.parse(readFileSync(new URL('../parity.json', import.meta.url).pathname, 'utf8')) as Record<string, string>;
test('every quick action opens a screen of the app, at most four a role', () => {
  for (const [role, list] of QUICK) {
    assert.ok(list.length > 0 && list.length <= 4, role);
    for (const q of list) { assert.ok(pages[q.path], `${role}: ${q.path}`); const t = routeFor(q.path); assert.ok(t && !('external' in t), q.path); }
  }
});
test('a card the site starts has the colours of the app', () => { assert.deepEqual(LOOK, lookOf(BRAND, 'boook', 'bed.double.fill')); });
test('the menu follows the person: staff first, then owner, then guest, and a visitor', () => {
  const first = (p: Parameters<typeof quickRoles>[0]) => quickItems(QUICK, quickRoles(p), 'ios')[0]!.params.path;
  assert.equal(first({ staff: { role: 'crew' }, owner: true, signedIn: true }), '/staff/turnovers');
  assert.equal(first({ staff: null, owner: true, signedIn: true }), '/owner');
  assert.equal(first({ staff: null, owner: false, signedIn: true }), '/account');
  assert.equal(first({ staff: null, owner: false, signedIn: false }), '/book');
});
test('only the writes that start or end a card read it again, and only when the site took them', async () => {
  const seen: boolean[] = []; const stop = onSent((u, b) => { seen.push(changesGlance(u, b)); });
  const send = (path: string, body: unknown, status = 200) => netFetch(`https://boook.ca/api/m/v1${path}`, { method: 'POST', body: JSON.stringify(body) }, (async () => new Response('{}', { status })) as never);
  await send('/stays/BK-10001/self-check', { step: 'in' }); await send('/staff/act', { do: 'turnover_start', p: {} }); await send('/staff/act', { do: 'turnover_check', p: {} }); await send('/glance', {});
  await send('/stays/BK-10001/self-check', { step: 'in' }, 422);
  stop(); assert.deepEqual(seen, [true, true, false, false]);
});
