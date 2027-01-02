import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHubSwitch } from './on.ts';

const answer = (status: number, location?: string) => (async () => new Response(null, { status, headers: location ? { location } : {} })) as typeof fetch;
const ask = (fetcher: typeof fetch, more = {}) => createHubSwitch({ slug: 'boook', hubUrl: 'https://hub.example.test', ready: true, fetcher, ...more })();

test('on only when the hub sends a person without a sign-in to its own sign-in page', async () => {
  assert.equal(await ask(answer(303, 'https://hub.example.test/id/sign-in?next=x')), true);
  assert.equal(await ask(answer(303, 'https://boook.ca/account/almash/callback?error=switched_off&state=x')), false);
  assert.equal(await ask(answer(429)), false);
  assert.equal(await ask((async () => { throw new Error('no answer'); }) as typeof fetch), false);
  assert.equal(await ask(answer(303, 'https://hub.example.test/id/sign-in'), { ready: false }), false, 'without the keys the way back cannot work');
});
test('the hub is asked at most once a minute', async () => {
  let asked = 0, t = 0;
  const on = createHubSwitch({ slug: 'boook', hubUrl: 'https://hub.example.test', ready: true, now: () => t, fetcher: (async () => { asked++; return new Response(null, { status: 303, headers: { location: 'https://hub.example.test/id/sign-in' } }); }) as typeof fetch });
  await on(); t = 59_999; await on(); assert.equal(asked, 1);
  t = 60_000; await on(); assert.equal(asked, 2);
});
