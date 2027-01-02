import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookCookie, lookRefuses, LOOK_COOKIE, readLook } from './look.ts';

const T = 'a'.repeat(64), person = `person.${T}`, role = `role.${T}`;
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('a look refuses every change outside the portal, and a look as a role refuses them in the portal too', () => {
  for (const p of ['/account', '/account/profile', '/owner/payouts', '/partners/portal/x/y', '/offer/abc', '/pay/card/x', '/api/account/issue', '/api/owner/photo', '/api/chat', '/api/leads', '/api/capture', '/sign/x', '/account-link/x', '/'])
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) for (const c of [person, role, '', 'junk']) assert.equal(lookRefuses(m, p, c), true, `${m} ${p} ${c}`);
  for (const p of ['/staff', '/staff/requests/x', '/admin/settings', '/api/staff/finish', '/api/list-sort']) {
    assert.equal(lookRefuses('POST', p, role), true, p); assert.equal(lookRefuses('POST', p, person), false, p); assert.equal(lookRefuses('POST', p, 'junk'), true, p);
  }
  assert.equal(lookRefuses('POST', '/staffx', person), true);
});
test('reading, closing the look and signing out always work, and without a look nothing changes', () => {
  for (const c of [person, role]) { assert.equal(lookRefuses('GET', '/account', c), false); for (const p of ['/staff/view-as', '/sso/logout', '/api/track', '/internal/v1/health']) assert.equal(lookRefuses('POST', p, c), false, p); }
  assert.equal(lookRefuses('POST', '/account', undefined), false);
});
test('the cookie is its own, closed to scripts, and never the sign-in of the Admin or a guest', () => {
  const c = lookCookie('person', T, 900);
  assert.match(c, /^__Host-boook_view=person\.a{64}; Path=\/; Max-Age=900; HttpOnly; Secure; SameSite=Lax$/);
  assert.deepEqual(readLook(person), { kind: 'person', token: T }); assert.equal(readLook(`admin.${T}`), null); assert.equal(readLook(undefined), null);
  const route = read('src/app/staff/view-as/route.ts');
  assert.doesNotMatch(route, /guestCookie|GUEST_COOKIE|setCookieHeader|clearCookieHeader|session_end/);
  assert.match(route, /realStaff\(\)/);
  assert.equal(LOOK_COOKIE, '__Host-boook_view');
});
test('the proxy asks before a page runs, and the pages of a person show who is looking', () => {
  assert.match(read('src/proxy.ts'), /lookRefuses\(req\.method, pathname/);
  for (const f of ['src/app/(site)/account/layout.tsx', 'src/app/(site)/owner/layout.tsx', 'src/app/(site)/partners/portal/[id]/[key]/page.tsx', 'src/features/portal/ui.tsx']) assert.match(read(f), /<LookBar /, f);
  // a partner link made for a look opens for the Admin who is looking only
  assert.match(read('src/app/(site)/partners/portal/[id]/[key]/page.tsx'), /look\?\.token !== key/);
});
