import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, money } from './api.ts';

test('calls carry the bearer token and the build, and read the answer', async () => {
  let seen: { url: string; headers: Record<string, string> } | null = null;
  const f = async (url: string, init: { headers: Record<string, string> }) => { seen = { url, headers: init.headers }; return { status: 200, json: async () => ({ ok: true, data: [{ number: 'BK-10001' }] }) }; };
  const api = createApi('https://boook.ca/api/m/v1', 3, async () => 'a'.repeat(64), f as never);
  const r = await api.stays();
  assert.ok(r.ok);
  assert.equal(seen!.url, 'https://boook.ca/api/m/v1/stays');
  assert.equal(seen!.headers.authorization, `Bearer ${'a'.repeat(64)}`);
  assert.equal(seen!.headers['x-boook-build'], '3');
});
test('no connection is an answer, not a crash', async () => {
  const api = createApi('https://x', 1, async () => null, (async () => { throw new Error('offline'); }) as never);
  const r = await api.me();
  assert.equal(r.ok, false); if (!r.ok) assert.equal(r.code, 'offline');
});
test('ids in paths are encoded', async () => {
  let url = '';
  const api = createApi('https://x', 1, async () => null, (async (u: string) => { url = u; return { status: 404, json: async () => ({ ok: false, code: 'not_found', error: 'x' }) }; }) as never);
  await api.place('a/b');
  assert.equal(url, 'https://x/places/a%2Fb');
});
test('money is CAD', () => assert.equal(money(12345), '$123.45'));
