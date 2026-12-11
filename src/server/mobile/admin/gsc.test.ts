import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gscDeepLink, mintGscState, readGscState } from './gsc.ts';

const SECRET = 's'.repeat(40), BIND = { staff: 'staff-1', sid: 'sid-1', th: 'a'.repeat(64) };
test('a minted state reads back with the session it was bound to', () => {
  const m = mintGscState(SECRET, BIND, 1_000_000);
  const r = readGscState(SECRET, m.state, 1_000_000);
  assert.equal(r?.staff, 'staff-1'); assert.equal(r?.th, BIND.th); assert.equal(r?.nonce, m.nonce);
});
test('two states never share a nonce', () => assert.notEqual(mintGscState(SECRET, BIND).nonce, mintGscState(SECRET, BIND).nonce));
test('a changed, foreign, expired or wrongly signed state is refused', () => {
  const m = mintGscState(SECRET, BIND, 1_000_000);
  assert.equal(readGscState('o'.repeat(40), m.state, 1_000_000), null);
  assert.equal(readGscState(SECRET, m.state, 1_000_000 + 11 * 60_000), null);
  assert.equal(readGscState(SECRET, m.state.replace(/.$/, (c) => (c === 'a' ? 'b' : 'a')), 1_000_000), null);
  const [body, sig] = m.state.slice(3).split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body!, 'base64url').toString()), staff: 'other' })).toString('base64url');
  assert.equal(readGscState(SECRET, `n1.${forged}.${sig}`, 1_000_000), null);
  for (const bad of [undefined, '', 'abc', 'n1.', 'n1.x.y.z', 'cookie-state-value']) assert.equal(readGscState(SECRET, bad), null);
});
test('the deep link carries only a result word', () => assert.equal(gscDeepLink('ok'), 'boook://admin-seo-connected?gsc=ok'));
