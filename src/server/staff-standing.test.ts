import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSession } from '@almash/kit/sso';
import { asksStaff, staffCookieNow, withCookie } from './staff-standing.ts';

const now = Math.floor(Date.now() / 1000);
const made = (ago: number) => ({ ...newSession({ sid: 's1', sub: 'p1', role: 'guest_support', functions: [], aal: 'aal2', sfa: now, mv: 1 }), checked_at: now - ago });

test('a person the hub has ended is refused on that same request, and so is a session the hub was silent about for too long', async () => {
  assert.equal(await staffCookieNow(made(60), () => { throw new Error('not asked inside 5 minutes'); }), 'keep');
  assert.equal(await staffCookieNow(made(400), async () => ({ active: false })), 'end');
  assert.equal(await staffCookieNow(made(400), async () => null), 'keep');
  assert.equal(await staffCookieNow(made(31 * 60), async () => null), 'end');
});

test('a changed role arrives in this site\'s own name; a role with no place here ends the session', async () => {
  const same = await staffCookieNow(made(400), async () => ({ active: true, role: 'service', mv: 1 }));
  assert.ok(typeof same === 'object' && same.role === 'guest_support' && same.checked_at >= now);
  const moved = await staffCookieNow(made(400), async () => ({ active: true, role: 'field', mv: 2 }));
  assert.ok(typeof moved === 'object' && moved.role === 'operations');
  assert.equal(await staffCookieNow(made(400), async () => ({ active: true, role: 'demo_reviewer', mv: 2 })), 'end');
});

test('the check covers staff pages, their downloads and the staff API, and the proxy sends the answer on with the request', () => {
  for (const p of ['/staff', '/staff/accounting/export', '/admin/seo', '/api/staff/export', '/api/files/1', '/api/live', '/app']) assert.equal(asksStaff(p), true, p);
  for (const p of ['/', '/stays', '/api/track', '/api/m/v1/me', '/apples', '/sso/start']) assert.equal(asksStaff(p), false, p);
  assert.equal(withCookie('a=1; __Host-boook_staff=x.y; b=2', '__Host-boook_staff', null), 'a=1; b=2');
  assert.equal(withCookie('a=1; __Host-boook_staff=x.y', '__Host-boook_staff', 'z'), 'a=1; __Host-boook_staff=z');
  const proxy = readFileSync(new URL('../proxy.ts', import.meta.url), 'utf8');
  assert.ok(proxy.indexOf("headers.set('cookie', withCookie(") > 0 && proxy.indexOf("headers.set('cookie', withCookie(") < proxy.indexOf('NextResponse.next({ request: { headers } })'));
});
