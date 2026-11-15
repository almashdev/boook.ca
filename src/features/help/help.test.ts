// "Stuck?" help: every portal page has an entry in the help map and its guide section exists; signing, payment and
// public pages are off; and the stuck detector's three signs (ported from the reference platform's help tests).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADMIN, CREW, GUEST, helpFor, OWNER, STAFF } from './routes.ts';
import { StuckDetector, pageName, stuckOptions } from './stuck.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const APP = join(ROOT, 'src', 'app');
function pages(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'api') out.push(...pages(p, `${base}/${f}`)); } else if (f === 'page.tsx') out.push(base.replace(/\/\([^)]+\)/g, '') || '/');
  }
  return out;
}
const slugs = (portal: string) => new Set((JSON.parse(readFileSync(join(ROOT, 'docs', 'guides', 'content', `${portal}.json`), 'utf8')) as { sections: Array<{ slug: string }> }).sections.map((s) => s.slug));
const keyOf = (base: string, r: string) => (r === base ? '' : r.slice(base.length + 1));

test('every portal page has a help entry, and its guide section exists', () => {
  const all = pages(APP);
  const sets: Array<[string, string, Record<string, string>]> = [['/staff', 'staff', STAFF], ['/admin', 'admin', ADMIN], ['/owner', 'owner', OWNER], ['/account', 'guest', GUEST]];
  for (const [base, portal, map] of sets) {
    const mine = all.filter((r) => r === base || r.startsWith(`${base}/`));
    assert.ok(mine.length > 0, `pages under ${base}`);
    const missing = mine.filter((r) => !(keyOf(base, r) in map));
    assert.deepEqual(missing, [], `${base} pages with no help entry`);
    const have = slugs(portal);
    for (const [k, v] of Object.entries(map)) if (v !== 'off') assert.ok(have.has(v), `${base}/${k}: section ${portal}/${v} is not in docs/guides/content`);
  }
  const crew = slugs('crew');
  for (const [k, v] of Object.entries(CREW)) assert.ok(crew.has(v), `crew ${k}: section ${v}`);
});

test('the portals get the right guides; public, payment and signing pages are off', () => {
  assert.equal(helpFor('/staff/requests/0b6f6d3e-0000-4000-8000-000000000001')?.pattern, '/staff/requests/[id]');
  assert.equal(helpFor('/staff/turnovers', 'crew')?.portal, 'crew');
  assert.equal(helpFor('/admin/settings')?.guide, 'settings');
  assert.equal(helpFor('/account/stays/BK-10001')?.guide, 'arrive');
  assert.equal(helpFor('/owner/statements/x')?.portal, 'owner');
  for (const off of ['/', '/book', '/offer/abc', '/pay/abc', '/owner/agreements/tok', '/account/sign-in', '/rewards']) assert.equal(helpFor(off), null, off);
});

const O = { idleMs: 180_000, errors: 3 };
test('idle: active without success for the whole window fires once; reading alone never does', () => {
  const a = new StuckDetector(O, 0);
  assert.equal(a.check(400_000), null, 'only reading');
  a.activity(10_000); a.activity(100_000);
  assert.equal(a.check(170_000), null);
  assert.equal(a.check(181_000), 'idle');
  assert.equal(a.check(200_000), null, 'once');
  a.progress(210_000); a.activity(220_000);
  assert.equal(a.check(300_000), null, 'a success starts over');
  assert.equal(a.check(391_000), 'idle');
  const gone = new StuckDetector(O, 0);
  gone.activity(1_000);
  assert.equal(gone.check(500_000), null, 'walked away: no prompt');
});

test('errors and back and forth', () => {
  const e = new StuckDetector(O, 0);
  e.error(1_000); e.error(1_100);
  e.error(5_000);
  assert.equal(e.check(5_001), null, 'one attempt reported twice counts once');
  e.error(9_000);
  assert.equal(e.check(9_001), 'errors');
  const l = new StuckDetector(O, 0);
  for (const [i, s] of ['?step=1', '?step=2', '?step=2', '?step=1'].entries()) l.step(s, i);
  assert.equal(l.check(10), null, 'one round trip');
  l.step('?step=2', 11);
  assert.equal(l.check(12), 'loop');
  const fwd = new StuckDetector(O, 0);
  for (const [i, s] of ['a', 'b', 'c', 'd', 'e'].entries()) fwd.step(s, i);
  assert.equal(fwd.check(10), null, 'moving forward is progress enough');
});

test('settings, the test override and the page name', () => {
  assert.deepEqual(stuckOptions(null), { on: true, idleMs: 180_000, errors: 3 });
  assert.deepEqual(stuckOptions({ on: false, idle_minutes: 5, errors: 4 }), { on: false, idleMs: 300_000, errors: 4 });
  assert.equal(stuckOptions({ idle_minutes: 3 }, 1500).idleMs, 1500);
  assert.equal(pageName('Payroll | BOOOK'), 'Payroll');
  assert.equal(pageName(''), 'this page');
});
