import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modesFor, startMode } from './nav/modes.ts';
import { isOffline, netFetch, onOffline, waitFor } from './net.ts';

test('the offline line shows on a failed call and goes with the next answer', async () => {
  const said: boolean[] = [], stop = onOffline((v) => said.push(v));
  await assert.rejects(netFetch('https://x.example.test', {}, async () => { throw new TypeError('no network'); }));
  await assert.rejects(netFetch('https://x.example.test', {}, async () => { throw new TypeError('no network'); }));
  assert.equal(isOffline(), true);
  await netFetch('https://x.example.test', {}, async () => new Response('{}', { status: 500 }));
  assert.equal(isOffline(), false); assert.deepEqual(said, [true, false]); stop();
});
test('a read asks once more while the site starts again, a write is sent once', async () => {
  let n = 0; const f = async () => new Response('{}', { status: ++n === 1 ? 502 : 200 });
  assert.equal((await netFetch('https://x.example.test', {}, f, 0)).status, 200); assert.equal(n, 2);
  n = 0; assert.equal((await netFetch('https://x.example.test', { method: 'POST' }, f, 0)).status, 502); assert.equal(n, 1);
  n = 0; const down = async () => { n++; return new Response('', { status: 503 }); };
  assert.equal((await netFetch('https://x.example.test', {}, down, 0)).status, 503); assert.equal(n, 2);
});
test('photos get more time than words', () => { assert.ok(waitFor(new FormData()) > waitFor('{}')); assert.equal(waitFor(undefined), waitFor('{}')); });
test('the app opens on the side a person works in, or the one they used last', () => {
  const none = { owner: false, staff: null, investor: false, partner: null };
  assert.deepEqual(modesFor(none), ['guest']); assert.equal(startMode(['guest'], 'staff'), 'guest');
  const both = modesFor({ ...none, owner: true, staff: { role: 'sales' } });
  assert.equal(startMode(both, null), 'staff'); assert.equal(startMode(both, 'owner'), 'owner');
});
