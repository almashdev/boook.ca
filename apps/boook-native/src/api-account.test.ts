import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAccountApi } from './api-account.ts';

type Seen = { url: string; method: string; headers: Record<string, string>; body?: unknown };
function make(answer: unknown = { ok: true, data: {} }) {
  const seen: Seen[] = [];
  const f = async (url: string, init: { method: string; headers: Record<string, string>; body?: unknown }) => { seen.push({ url, method: init.method, headers: init.headers, body: init.body }); return { status: 200, json: async () => answer }; };
  return { seen, api: createAccountApi('https://boook.ca/api/m/v1', 4, async () => 'a'.repeat(64), async () => 'B'.repeat(43), f as never) };
}
test('guest calls carry the guest bearer and the build', async () => {
  const { api, seen } = make();
  await api.fix('name', 'Gina');
  assert.equal(seen[0]!.url, 'https://boook.ca/api/m/v1/account/fix'); assert.equal(seen[0]!.headers.authorization, `Bearer ${'a'.repeat(64)}`); assert.equal(seen[0]!.headers['x-boook-build'], '4');
  assert.deepEqual(JSON.parse(seen[0]!.body as string), { fix: 'name', value: 'Gina' });
});
test('investor calls carry the investor token, never the guest one', async () => {
  const { api, seen } = make();
  await api.investor(); await api.investorDocument('x/y');
  assert.equal(seen[0]!.headers.authorization, `Bearer ${'B'.repeat(43)}`); assert.equal(seen[1]!.url, 'https://boook.ca/api/m/v1/investor/documents/x%2Fy');
});
test('partner calls carry no bearer: the id and key travel in the body', async () => {
  const { api, seen } = make();
  await api.partner('11111111-1111-4111-8111-111111111111', 'f'.repeat(64));
  assert.equal(seen[0]!.headers.authorization, undefined); assert.deepEqual(JSON.parse(seen[0]!.body as string), { id: '11111111-1111-4111-8111-111111111111', key: 'f'.repeat(64) });
});
test('uploads go as a form with the guest bearer and no JSON header', async () => {
  const { api, seen } = make();
  const form = new FormData(); form.append('body', 'x');
  await api.issue('BK-10001', form, 'k1');
  assert.equal(seen[0]!.url, 'https://boook.ca/api/m/v1/stays/BK-10001/issue'); assert.equal(seen[0]!.method, 'POST'); assert.ok(seen[0]!.body instanceof FormData);
  assert.equal(seen[0]!.headers['content-type'], undefined); assert.equal(seen[0]!.headers['idempotency-key'], 'k1'); assert.equal(seen[0]!.headers.authorization, `Bearer ${'a'.repeat(64)}`);
});
test('ids in paths are encoded; the owner and stay paths are the contract\'s', async () => {
  const { api, seen } = make();
  await api.stayMore('BK-10001'); await api.property('p/1'); await api.photoChange('p', 'ph', 'cover'); await api.statement('s'); await api.chargeKit('BKC-1000');
  assert.deepEqual(seen.map((s) => s.url.replace('https://boook.ca/api/m/v1', '')), ['/stays/BK-10001/more', '/owner/properties/p%2F1', '/owner/properties/p/photo-change', '/owner/statements/s', '/charges/BKC-1000/kit']);
});
test('no connection is an answer, not a crash; an upload too', async () => {
  const api = createAccountApi('https://x', 1, async () => null, async () => null, (async () => { throw new Error('offline'); }) as never);
  const r = await api.rewards(); assert.equal(r.ok, false); if (!r.ok) assert.equal(r.code, 'offline');
  const u = await api.issue('BK-10001', new FormData(), 'k1'); assert.equal(u.ok, false); if (!u.ok) assert.equal(u.code, 'offline');
});
