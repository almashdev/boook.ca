import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFault, bearerToken, foldEmail, linkToken, matchRoute, MOBILE_ROUTES, readNotify } from './contract.ts';

test('every route is unique and matches itself', () => {
  const keys = MOBILE_ROUTES.map((r) => `${r.method} ${r.path}`);
  assert.equal(new Set(keys).size, keys.length);
  for (const r of MOBILE_ROUTES) assert.equal(matchRoute(r.method, r.path.replace(':id', 'BK-10001'))?.route.path, r.path);
});
test('ids are letters, digits and dashes only; unknown paths are null', () => {
  assert.equal(matchRoute('GET', '/stays/BK-10001')?.id, 'BK-10001');
  for (const f of ['stay_request', 'contact', 'owner_application']) assert.equal(matchRoute('POST', `/forms/${f}`)?.id, f); // form ids have an underscore
  assert.equal(matchRoute('GET', '/stays/..%2F'), null);
  assert.equal(matchRoute('GET', '/nope'), null);
  assert.equal(matchRoute('DELETE', '/me'), null);
});
test('the bearer is exactly 64 hex characters', () => {
  assert.equal(bearerToken(`Bearer ${'a'.repeat(64)}`), 'a'.repeat(64));
  assert.equal(bearerToken(`Bearer ${'a'.repeat(63)}`), null);
  assert.equal(bearerToken('Basic abc'), null);
  assert.equal(bearerToken(null), null);
});
test('emails fold one way (NFKC, lower case) and long ones are refused', () => {
  assert.equal(foldEmail(' Gina@Example.TEST '), 'gina@example.test');
  assert.equal(foldEmail('ｇｉｎａ@example.test'), 'gina@example.test');
  assert.equal(foldEmail(`${'a'.repeat(250)}@example.test`), '');
  assert.equal(foldEmail('not an email'), '');
});
test('the sign-in link gives its token', () => {
  const t = 'b'.repeat(64);
  assert.equal(linkToken(`https://boook.ca/account-link/${t}?next=/account`), t);
  assert.equal(linkToken(t), t);
  assert.equal(linkToken('https://boook.ca/account-link/xyz'), null);
});
test('notification choices: unknown and prototype keys are dropped', () => {
  const n = readNotify(JSON.parse('{"types":{"reviews":{"email":true},"__proto__":{"email":true},"BAD":{}},"frequency":"weekly","quiet_on":true,"quiet_from":"22:00","quiet_until":"7am"}'));
  assert.deepEqual(Object.keys(n.types), ['reviews']);
  assert.equal(n.frequency, 'weekly'); assert.equal(n.quiet_from, '22:00'); assert.equal(n.quiet_until, '');
  assert.equal(({} as Record<string, unknown>).email, undefined);
});
test('a fault from the app: the screen without ids, the message cut, junk dropped', () => {
  assert.deepEqual(appFault('/staff/requests/24018d9c-322c-4e1d-b249-42545a341f27?x=a@b.ca', 'TypeError: x'), { kind: 'crash', path: '/app/staff/requests/id', message: 'In the phone app: TypeError: x' });
  assert.equal(appFault('portal stay', 'E')!.path, '/app/portal-stay');
  assert.equal(appFault('app', ''), null); assert.equal(appFault(5, 'x'), null);
  assert.ok(appFault('a', 'y'.repeat(900))!.message.length < 310);
});
