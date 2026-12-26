import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AGENT_AFTER, makeAgentStep, makeHeldMail, NOT_SENT } from './agent-step.ts';

const run = (answer: unknown, fail = false) => {
  const sent: unknown[] = [];
  return { sent, step: makeAgentStep(async () => answer, async (k, r, p) => { if (fail) throw new Error('down'); sent.push([k, r, p]); }) };
};
const call = { tool: 'chat_reply', args: { id: 'x', body: 'Hello' }, confirm: true };
test('a confirmed tool runs the same follow-up as the button of a person', async () => {
  const a = run({ ok: true, result: { id: 'x' }, after: { id: 'x', email: 'v@guest.ca', token: 'k' } });
  assert.deepEqual(await a.step('h', 'call', call), { ok: true, result: { id: 'x' } }, 'the agent never reads the key of a link');
  assert.deepEqual(a.sent, [['chat_reply', { id: 'x', email: 'v@guest.ca', token: 'k' }, { id: 'x', body: 'Hello' }]]);
});
test('the answer of the database after an offer: the email gets the key of the link, the agent and nothing it reads has it', async () => {
  const key = 'ab12'.repeat(16), row = { offer_id: 'o1', number: 'BK-1', to: 'v@guest.ca', name: 'Vera' }; // app._agent_clean takes out the keys and hides one inside a text
  const a = run({ ok: true, result: { ...row, url: '/offer/(hidden)' }, after: { ...row, url: `/offer/${key}`, token: key, offer_token: key } });
  const out = await a.step('h', 'call', { tool: 'send_offer', args: { id: 'x', message: 'Hello' }, confirm: true });
  assert.deepEqual(out, { ok: true, result: { ...row, url: '/offer/(hidden)' } });
  assert.ok(!JSON.stringify(out).includes(key));
  assert.deepEqual(a.sent, [['offer_send', { ...row, url: `/offer/${key}`, token: key, offer_token: key }, { id: 'x', message: 'Hello' }]]);
});
test('the newest engine keeps the whole answer for the site before it cleans it, and answers `after` for a confirmed change only', () => {
  const dir = new URL('../../db/migrations/', import.meta.url), sql = readdirSync(dir).sort().reverse().map((f) => readFileSync(new URL(f, dir), 'utf8')).find((s) => s.includes('function app._agent_call('))!;
  const body = sql.slice(sql.lastIndexOf('function app._agent_call('));
  assert.ok(body.indexOf('v_full := v; v := app._agent_clean(v);') > 0);
  assert.equal(body.split("'after', v_full").length, 2); assert.ok(body.includes("when 'done' then jsonb_build_object('result', v, 'after', v_full)"));
});
test('a preview, a refusal, a read and any other step send nothing', async () => {
  for (const [out, op, args] of [[{ ok: true, preview: true, would_answer: { email: 'v@guest.ca' } }, 'call', call], [{ ok: true, refused: true }, 'call', call], [{ ok: true, result: { email: 'v@guest.ca' } }, 'call', { tool: 'read_chat' }],
    [{ ok: true, result: { email: 'v@guest.ca' } }, 'academy_submit', call], [null, 'call', call]] as const) {
    const a = run(out); assert.equal(await a.step('h', op, args), out); assert.equal(a.sent.length, 0);
  }
});
test('a change with no follow-up sends nothing, and a tool name is never an object key', async () => {
  for (const tool of ['stay_note', 'constructor']) { const a = run({ ok: true, result: {}, after: { token: 'k' } }); assert.deepEqual(await a.step('h', 'call', { tool }), { ok: true, result: {} }); assert.equal(a.sent.length, 0); }
});
test('an email that cannot be queued is said, and the change still counts as done', async () => {
  const out = await run({ ok: true, result: { id: 'x' }, after: { id: 'x' } }, true).step('h', 'call', call) as { ok: boolean; message: string };
  assert.equal(out.ok, true); assert.equal(out.message, NOT_SENT);
});
test('every tool with a follow-up exists, and every door write that needs one has it', () => {
  const tools = (JSON.parse(readFileSync(new URL('../../docs/agents/agents.json', import.meta.url), 'utf8')) as { roles: Array<{ tools: Array<{ tool: string; name: string; call: string }> }> }).roles.flatMap((r) => r.tools);
  const after = readFileSync(new URL('./mobile/staff/after.ts', import.meta.url), 'utf8'), cases = new Set([...after.matchAll(/case '([a-z_]+)'/g)].map((m) => m[1]!));
  for (const [t, k] of Object.entries(AGENT_AFTER)) { assert.ok(tools.some((x) => x.tool === t), t); assert.ok(cases.has(k), k); }
  for (const x of tools) if (x.call.endsWith('_do') && cases.has(x.name)) assert.equal(AGENT_AFTER[x.tool], x.name, x.tool);
});
test('the email of a fixed text goes out as the email of that reply, and a tool with no email sends nothing', async () => {
  const sent: unknown[] = [], held = makeHeldMail(async (k, r, p) => { sent.push([k, r, p]); });
  await held({ tool: 'chat_reply', args: { id: 'x', body: 'We have it.' }, answer: { id: 'x', email: 'v@guest.ca', token: 'k' } });
  await held({ tool: 'problem_reply', args: { id: 'y' }, answer: { id: 'y', email: 'v@guest.ca' } });
  assert.deepEqual(sent, [['chat_reply', { id: 'x', email: 'v@guest.ca', token: 'k' }, { id: 'x', body: 'We have it.' }]]);
});
