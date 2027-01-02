import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DbRefusal, GENERIC, refusal, refusalStatus, rpcOverPostgrest, rpcRequest } from './postgrest.ts';

const cfg = { url: 'https://api.example.test/', key: 'k' };
test('rpc request: schema app, service key, JSON body', () => {
  const { url, init } = rpcRequest(cfg, 'capture', { p: { form: 'contact' }, p_visitor: null });
  assert.equal(url, 'https://api.example.test/rest/v1/rpc/capture');
  const h = init.headers as Record<string, string>;
  assert.equal(h['content-profile'], 'app'); assert.equal(h.apikey, 'k');
  assert.deepEqual(JSON.parse(init.body as string), { p: { form: 'contact' }, p_visitor: null });
  assert.throws(() => rpcRequest(cfg, 'x; drop', {}));
});
test('a message the database wrote for people is shown; anything else is not', async () => {
  const say = async (status: number, body: unknown) => rpcOverPostgrest(cfg, 'capture', {}, (async () => new Response(JSON.stringify(body), { status })) as typeof fetch);
  await assert.rejects(say(400, { code: 'P0001', message: 'Please add your name.' }), (e: DbRefusal) => e.message === 'Please add your name.' && refusalStatus(e) === 400);
  await assert.rejects(say(400, { code: 'P0429', message: 'Too many.' }), (e: DbRefusal) => refusalStatus(e) === 429);
  await assert.rejects(say(500, { code: '42P01', message: 'relation "app.secret" does not exist' }), (e: DbRefusal) => e.message === GENERIC && refusalStatus(e) === 503);
  await assert.rejects(say(400, { code: '25006', message: 'cannot execute UPDATE in a read-only transaction' }), (e: DbRefusal) => e.message === 'You are only looking. Nothing was changed.' && !e.later);
  assert.deepEqual(await say(200, { ok: true }), { ok: true });
  assert.equal(refusal({ code: '23505', message: 'duplicate key value (email)=(a@example.test)' }).message, GENERIC);
});

test('a refusal under a code Postgres uses too is shown when it is ours, and hidden when it is not', () => {
  const says = (code: string, message: string) => new DbRefusal(message, code).message;
  for (const [code, m] of [['22023', 'The transit number is 5 digits.'], ['P0002', 'That recording is no longer kept.'], ['42501', 'Only an Admin may do this.'], ['42883', 'That action is not available.'], ['23505', 'That email already belongs to an investor.']] as const) assert.equal(says(code, m), m);
  for (const [code, m] of [['22023', 'cannot extract elements from an object'], ['22023', 'invalid value for parameter "TimeZone": "zz"'], ['22023', 'Unknown read secret_list'], ['P0002', 'query returned no rows'], ['42501', 'permission denied for table staff'], ['23505', 'duplicate key value violates unique constraint "investor_email"'], ['42883', 'function app.x(integer) does not exist']] as const) assert.equal(says(code, m), GENERIC, m);
});

test('an upload queue tries again when the database could not answer, and never when a rule said no', () => {
  for (const code of ['', 'P0429', '08006', '53300', '57014']) assert.equal(new DbRefusal('x', code).later, true, code);
  for (const code of ['P0001', 'P0002', '22023', '23505', '42501']) assert.equal(new DbRefusal('x', code).later, false, code);
});
