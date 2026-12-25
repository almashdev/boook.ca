import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { layBar, planFor, unnamed } from '@almash/kit/native-app/bar-map';
import { TABS } from '../../../src/server/mobile/staff/access.ts';
import { BAR, placeOf } from './bar-map.ts';
import { FLOW_PATHS } from './nav/flows-paths.ts';
import { pathOf, routeFor } from './nav/routes.ts';
import { SIDE_TABS, STAFF_MENU } from './nav/tab-list.ts';
import { PULL } from './screens/Account/logic.ts';

const parity = JSON.parse(String(readFileSync(fileURLToPath(new URL('../parity.json', import.meta.url).href)))) as Record<string, string>;
const pages = Object.entries(parity).filter(([, s]) => !s.startsWith('none')).map(([p]) => p);
const tabs = [...new Set([...Object.values(SIDE_TABS).flat(), STAFF_MENU].map((t) => t.id).concat(Object.values(TABS).flat().map((t) => `staff:${t.path}`)))];

test('every tab, every page of the site and every other screen has its buttons', () => {
  assert.deepEqual(unnamed(BAR, [...tabs, ...pages, ...Object.values(FLOW_PATHS).map((p) => `/${p.replace(/:(\w+)/g, '[$1]')}`)]), []);
  assert.deepEqual(unnamed(BAR, ['staff:/staff/other', '/something-new']), ['staff:/staff/other', '/something-new'], 'a new one is seen');
});
test('a screen of the stack is the page of its address, so it gets that page\'s buttons', () => {
  const id = '11111111-2222-4333-8444-555555555555';
  for (const p of pages) {
    const url = p.replace('[id]/[key]', `${id}/${'a'.repeat(64)}`).replace('stays/[number]', 'stays/BK-10001').replace('[id]', id).replace('[token]', 'b'.repeat(40)).replace(/\[\.*\w+\]/g, 'one'), r = routeFor(url);
    assert.ok(r && 'name' in r, p);
    if (['/account/house/[id]', '/owner/not-yet', '/investor/sign-in'].includes(p)) continue; // these open another page of the same side
    assert.equal(planFor(BAR, { path: pathOf(r.name, r.params) }), planFor(BAR, { path: p }), `${p} is ${pathOf(r.name, r.params)}`);
  }
});
test('staff have no Call, and signing and paying have nothing in sight', () => {
  for (const at of [...tabs.filter((t) => t.startsWith('staff:')).map((tab) => ({ tab })), { path: '/staff/leads/1' }, { path: '/admin/seo' }]) { const l = layBar(planFor(BAR, at), () => true, 'tab' in at); assert.ok(![...l.lead, ...l.main, ...l.more].includes('call')); assert.ok(l.main.includes('alerts') || l.more.includes('alerts')); }
  for (const path of ['/offer/abc', '/pay/card/1', '/owner/properties/1/sign', '/owner/agreements/abc', '/account/sign-in']) assert.deepEqual(layBar(planFor(BAR, { path }), () => true, false).main, [], path);
});
test('a list\'s own buttons have a place', () => {
  for (const a of Object.values(PULL).flat()) assert.notEqual(placeOf(a.id), 'page', a.id);
  assert.equal(placeOf('contact'), 'page');
});
