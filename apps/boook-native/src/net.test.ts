import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modesFor, startMode } from './nav/modes.ts';
import { isOffline, netFetch, onOffline, waitFor } from './net.ts';
import { errorWords } from './report-words.ts';

test('the offline line shows on a failed call and goes with the next answer', async () => {
  const said: boolean[] = [], stop = onOffline((v) => said.push(v));
  await assert.rejects(netFetch('https://x.example.test', {}, async () => { throw new TypeError('no network'); }));
  await assert.rejects(netFetch('https://x.example.test', {}, async () => { throw new TypeError('no network'); }));
  assert.equal(isOffline(), true);
  await netFetch('https://x.example.test', {}, async () => new Response('{}', { status: 500 }));
  assert.equal(isOffline(), false); assert.deepEqual(said, [true, false]); stop();
});
test('photos get more time than words', () => { assert.ok(waitFor(new FormData()) > waitFor('{}')); assert.equal(waitFor(undefined), waitFor('{}')); });
test('a fault report carries no address, link, id or number of a person', () => {
  const w = errorWords(new TypeError(`No answer for ann@example.test at https://boook.ca/offer/${'a'.repeat(64)} key ${'b'.repeat(40)} phone 14165550100`));
  assert.ok(w.startsWith('TypeError: No answer')); assert.ok(!/ann|boook\.ca|a{20}|b{20}|1416/.test(w), w);
  assert.equal(errorWords({ secret: 'x' }), 'Error');
});
test('the app opens on the side a person works in, or the one they used last', () => {
  const none = { owner: false, staff: null, investor: false, partner: null };
  assert.deepEqual(modesFor(none), ['guest']); assert.equal(startMode(['guest'], 'staff'), 'guest');
  const both = modesFor({ ...none, owner: true, staff: { role: 'sales' } });
  assert.equal(startMode(both, null), 'staff'); assert.equal(startMode(both, 'owner'), 'owner');
});
