import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { aiChat } from '@almash/kit/ai';
import { aiLlm, fakeLlm, llm } from './index.ts';

const src = [{ slug: 'requests', title: 'Stay requests', blurb: 'Answer every request within the hour. Then send an offer.', text: '' }];
test('the fake answers from the best guide section', async () => {
  const a = await fakeLlm.answer('how do I answer a request', src);
  assert.equal(a.provider, 'guides');
  assert.match(a.text, /^Stay requests: Answer every request/);
});
test('the fake says when the guide has nothing', async () => assert.match((await fakeLlm.answer('x', [])).text, /does not cover/));
test('the real adapter sends only the question and guide text, and reads the answer', async () => {
  let user = '';
  const call = (async (_e: unknown, c: { user: string }) => { user = c.user; return { ok: true, content: 'Open the request and press Send offer.', promptTokens: 1, outputTokens: 1, model: 'm' }; }) as unknown as typeof aiChat;
  const a = await aiLlm(() => undefined, call).answer('how?', src);
  assert.equal(a.provider, 'llm'); assert.equal(a.text, 'Open the request and press Send offer.');
  assert.match(user, /Stay requests/);
});
test('the real adapter falls back to the guides on an error', async () => {
  const call = (async () => ({ ok: false, reason: 'unavailable', message: 'no' })) as unknown as typeof aiChat;
  assert.equal((await aiLlm(() => undefined, call).answer('how?', src)).provider, 'guides');
});
test('no AI key means the guides answer', () => assert.equal(llm(() => undefined), fakeLlm));
test('the real adapter hands the spend guard and its purpose to the kit call', async () => {
  let seen: { purpose?: string; hasSpend: boolean } | null = null;
  const call = (async (_e: unknown, _c: unknown, o: { purpose?: string; spend?: unknown }) => { seen = { purpose: o.purpose, hasSpend: !!o.spend }; return { ok: true, content: 'Answer.', promptTokens: 1, outputTokens: 1, model: 'm' }; }) as unknown as Parameters<typeof aiLlm>[1];
  await aiLlm(() => undefined, call, { stopped: async () => false, record: () => undefined }).answer('how?', [{ slug: 's', title: 'T', text: 'Body text.' }]);
  assert.deepEqual(seen, { purpose: 'staff_assistant', hasSpend: true });
});
