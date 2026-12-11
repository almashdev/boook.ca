import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NOT_REAL, prove, type Native } from './attest.ts';

const N = 'a'.repeat(48);
function setup(over: Partial<Native> = {}, nonce: { required: boolean; play_project?: string | null } = { required: true }) {
  const calls: string[] = []; let key: string | null = null, n = 0;
  const c = { get: async (p: string) => { calls.push(`GET ${p}`); return { ok: true as const, data: { nonce: `${++n}`.padEnd(48, 'a'), expires_in: 300, play_project: null, ...nonce } } as never; },
    post: async (p: string) => { calls.push(`POST ${p}`); return { ok: true as const, data: {} } as never; } };
  const native: Native = { platform: 'ios', supported: async () => true, keyId: { get: async () => key, set: async (k) => { key = k; } },
    generateKey: async () => 'KEY', attestKey: async () => 'ATT', assertion: async (k, ch) => `${k}:${ch}`, prepareProvider: async () => {}, integrityToken: async (h) => `tok:${h}`, ...over };
  return { c, native, calls };
}
test('nothing is sent when the server does not ask for a proof', async () => {
  const s = setup({}, { required: false });
  assert.deepEqual(await prove(s.c, s.native), { ok: true, proof: null }); assert.deepEqual(s.calls, ['GET /attest/nonce']);
});
test('a new iPhone registers its key, then signs a second nonce', async () => {
  const s = setup(); const r = await prove(s.c, s.native);
  assert.deepEqual(s.calls, ['GET /attest/nonce', 'POST /attest/register', 'GET /attest/nonce']);
  assert.ok(r.ok && r.proof?.platform === 'ios' && r.proof.key_id === 'KEY' && r.proof.nonce.startsWith('2'));
  const again = await prove(s.c, s.native); assert.ok(again.ok && again.proof?.platform === 'ios' && s.calls.filter((x) => x.includes('register')).length === 1);
});
test('Android sends the Play token bound to the nonce', async () => {
  const s = setup({ platform: 'android' }, { required: true, play_project: '123' });
  const r = await prove(s.c, s.native); assert.ok(r.ok && r.proof?.platform === 'android' && r.proof.token === `tok:${r.proof.nonce}`);
});
test('an unsupported phone or a native failure gives the plain refusal and never throws', async () => {
  assert.deepEqual(await prove(...((s) => [s.c, s.native] as const)(setup({ supported: async () => false }))), { ok: false, error: NOT_REAL });
  assert.deepEqual(await prove(...((s) => [s.c, s.native] as const)(setup({ generateKey: async () => { throw new Error('x'); } }))), { ok: false, error: NOT_REAL });
  assert.equal(N.length, 48);
});
