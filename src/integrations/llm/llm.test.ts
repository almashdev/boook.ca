import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anthropicLlm, fakeLlm } from './index.ts';

const src = [{ slug: 'requests', title: 'Stay requests', blurb: 'Answer every request within the hour. Then send an offer.', text: '' }];
test('the fake answers from the best guide section', async () => {
  const a = await fakeLlm.answer('how do I answer a request', src);
  assert.equal(a.provider, 'guides');
  assert.match(a.text, /^Stay requests: Answer every request/);
});
test('the fake says when the guide has nothing', async () => assert.match((await fakeLlm.answer('x', [])).text, /does not cover/));
test('the real adapter sends only the question and guide text, and reads the answer', async () => {
  let body = '';
  const post = (async (_u: string, o: { body: string }) => { body = o.body; return new Response(JSON.stringify({ content: [{ type: 'text', text: 'Open the request and press Send offer.' }] })); }) as unknown as typeof fetch;
  const a = await anthropicLlm('k', 'm', post).answer('how?', src);
  assert.equal(a.provider, 'llm'); assert.equal(a.text, 'Open the request and press Send offer.');
  assert.match(body, /Stay requests/);
});
test('the real adapter falls back to the guides on an error', async () => {
  const post = (async () => new Response('no', { status: 500 })) as unknown as typeof fetch;
  assert.equal((await anthropicLlm('k', 'm', post).answer('how?', src)).provider, 'guides');
});
