import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCrowd, GRID_PAGE, waitHeaders, MAX_ADDRESSES, PER_ADDRESS, UNPROVEN_A_SECOND, UNPROVEN_BURST, type Visit } from './crowd.ts';

const T = 1_800_000_000_000;
const v = (o: Partial<Visit> = {}): Visit => ({ address: '203.0.113.1', crawler: false, browser: true, secFetch: true, cookie: false, now: T, ...o });

test('programs posing as browsers share a small rate; people and named crawlers go on', () => {
  const crowd = createCrowd(); let ok = 0;
  // ten seconds of 22 pages a second, each from a new address
  for (let i = 0; i < 220; i++) if (crowd(v({ address: `198.51.100.${i}`, secFetch: false, now: T + Math.floor(i / 22) * 1000 })) === 'pass') ok++;
  assert.ok(ok <= UNPROVEN_BURST + 10 * UNPROVEN_A_SECOND, String(ok));
  const now = T + 9000;
  assert.equal(crowd(v({ secFetch: false, now })), 'unproven');
  assert.equal(crowd(v({ now })), 'pass');
  assert.equal(crowd(v({ secFetch: false, cookie: true, now })), 'pass');
  assert.equal(crowd(v({ secFetch: false, crawler: true, now })), 'pass');
  assert.equal(crowd(v({ secFetch: false, browser: false, now })), 'pass');
  assert.equal(crowd(v({ secFetch: false, now: now + 1000 })), 'pass');
});
test('one address that opens too many pages waits for the next minute', () => {
  const crowd = createCrowd();
  for (let i = 0; i < PER_ADDRESS; i++) assert.equal(crowd(v()), 'pass');
  assert.equal(crowd(v()), 'address');
  assert.equal(crowd(v({ address: '203.0.113.2' })), 'pass');
  assert.equal(crowd(v({ now: T + 60_000 })), 'pass');
});
test('a flood of addresses does not fill the memory', () => {
  const crowd = createCrowd();
  for (let i = 0; i < MAX_ADDRESSES + 5; i++) crowd(v({ address: `a${i}` }));
  for (let i = 0; i < PER_ADDRESS + 5; i++) assert.equal(crowd(v({ address: 'late' })), 'pass');
});
test('an old browser gets a cookie from the wait page, so its next try goes on; a flooding address gets none', () => {
  assert.match(waitHeaders('unproven')['set-cookie']!, /^boook_seen=1;/);
  assert.equal(waitHeaders('address')['set-cookie'], undefined);
});
test('only the big page trees are counted', () => {
  for (const p of ['/boats', '/boats/a/b', '/book', '/in/x']) assert.ok(GRID_PAGE.test(p), p);
  for (const p of ['/', '/account', '/offer/x', '/booking', '/api/health', '/healthz', '/contact']) assert.equal(GRID_PAGE.test(p), false, p);
});
