import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ROLES } from '../../server/mobile/staff/doc.ts';
import { barFor, groupsFor, homeOf, mayOpen, youFor } from './nav.ts';

const APP = join(import.meta.dirname, '../../app');
const pages = (dir: string, base: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? (n.startsWith('[') ? [] : pages(p, `${base}/${n}`)) : n === 'page.tsx' ? [base] : []; });
const linksOf = (role: (typeof ROLES)[number]) => [...groupsFor(role).flatMap((g) => g.links), ...youFor(role)];

test('every role has at most 7 groups, and no two links in its menu share a name or a page', () => {
  for (const role of ROLES) {
    const l = linksOf(role);
    assert.ok(groupsFor(role).length <= 7, role);
    assert.equal(new Set(l.map((x) => x.label)).size, l.length, `${role}: a name twice`);
    assert.equal(new Set(l.map((x) => x.href)).size, l.length, `${role}: a page twice`);
  }
});
test('a menu holds only pages that exist and that its role may open, and the start page and bottom bar too', () => {
  for (const role of ROLES) for (const h of [...linksOf(role).map((x) => x.href), ...barFor(role).map((x) => x.href), homeOf(role)]) {
    assert.ok(mayOpen(role, h), `${role} ${h}`);
    assert.ok(existsSync(join(APP, h, 'page.tsx')), h);
  }
});
test('every page without an id is in the Admin menu, save the ones opened from another page', () => {
  const FROM_A_PAGE = ['/admin' /* goes to Listings */, '/staff/no-access', '/staff/search', '/staff/bug', '/staff/requests/new', '/staff/agents' /* an Admin has /admin/agents */];
  const menu = new Set(linksOf('admin').map((x) => x.href));
  const missing = [...pages(join(APP, 'staff'), '/staff'), ...pages(join(APP, 'admin'), '/admin')].filter((p) => !menu.has(p) && !FROM_A_PAGE.includes(p));
  assert.deepEqual(missing, []);
});
