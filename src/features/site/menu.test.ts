import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { validateMenu } from '@almash/kit/site-menu/rules';
import type { MenuItem } from '@almash/kit/site-menu';
import { MENU } from './menu.ts';

const flat = (l: MenuItem[]): MenuItem[] => l.flatMap((i) => [i, ...flat(i.children ?? [])]);

test('the menu passes the kit rules', () => assert.deepEqual(validateMenu(MENU), []));
test('the menu opens the one list for the five things Boook is for', () => {
  assert.deepEqual(MENU[0]!.children!.slice(0, 5).map((i) => i.href), ['/book?type=car', '/book?type=boat', '/book?type=jet_ski', '/book?type=stay', '/book?type=chauffeur']);
  assert.ok(flat(MENU).length <= 49 && flat(MENU).every((i) => (i.children ?? []).length <= 7));
  assert.doesNotMatch(JSON.stringify(MENU), /ticket|event|club|villa|manage|concierge/i);
});
test('every menu link has a page', () => {
  for (const i of flat(MENU)) { const path = i.href.split('?')[0]; assert.ok(existsSync(new URL(`../../app/(site)${path}/page.tsx`, import.meta.url)) || existsSync(new URL(`../../app${path}/page.tsx`, import.meta.url)), `${i.href} has no page`); }
});
