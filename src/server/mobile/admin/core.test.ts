import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAdminHandlers, WRITES, type AdminDeps, type StaffLike } from './core.ts';
import { ROUTES } from '../../../features/mobile/routes/admin.ts';

type Seen = { call: string; name: string; p: Record<string, unknown> | undefined };
function setup(staff: StaffLike | null) {
  const seen: Seen[] = [], rpcs: Array<{ fn: string; args?: Record<string, unknown> }> = [], forms: Array<{ op: string; f: FormData }> = [];
  const d: AdminDeps = {
    staff: async () => staff,
    door: async <T,>(_s: StaffLike, call: string, name: string, p?: Record<string, unknown>) => { seen.push({ call, name, p }); return (name === 'listing' ? { listing: { id: 'x' }, cities: [], areas: [], types: [] } : { id: 'new-id' }) as T; },
    rpc: async <T,>(fn: string, args?: Record<string, unknown>) => { rpcs.push({ fn, args }); return {} as T; },
    cacheStats: () => ({ memory: 1 }),
    deck: () => ({ deck: { slides: [] }, updates: [] }),
    learnRead: async () => ({ ok: 1 }),
    learnSave: async (_s, f) => { forms.push({ op: 'learn', f }); return { ok: true }; },
    investorRead: async () => ({ library: { kinds: [] }, investors: [] }),
    investorDo: async (op, _s, f) => { forms.push({ op, f }); return { ok: true, message: 'Saved.' }; },
    hubUp: async () => false,
    breakGlass: async (_r, password) => (password === 'good' ? { ok: true, token: 't'.repeat(40), minutes: 30 } : { ok: false, error: 'The password or the code is not right.', status: 403 })
  };
  return { h: makeAdminHandlers(d), seen, rpcs, forms };
}
const get = (path: string, id: string | null = null) => ({ req: new Request(`https://x.test/api/m/v1${path}`), url: new URL(`https://x.test/api/m/v1${path}`), id });
const post = (path: string, body: unknown, id: string | null = null) => ({ req: new Request(`https://x.test/api/m/v1${path}`, { method: 'POST', body: JSON.stringify(body) }), url: new URL(`https://x.test/api/m/v1${path}`), id });
const PUBLIC = new Set(['GET /admin/break-glass', 'POST /admin/break-glass/sign-in']);

test('every route has a handler and every handler has a route', () => {
  const { h } = setup({ id: 'a', role: 'admin' });
  assert.deepEqual(Object.keys(h).sort(), ROUTES.map((r) => `${r.method} ${r.path}`).sort());
});
test('no session is 401 and a non-Admin is 403 on every admin route; nothing reaches the database', async () => {
  for (const staff of [null, { id: 's', role: 'sales' }, { id: 's', role: 'finance' }]) {
    const { h, seen, rpcs, forms } = setup(staff);
    for (const [key, fn] of Object.entries(h)) {
      if (PUBLIC.has(key)) continue;
      const [m, path] = key.split(' ');
      const r = await fn(m === 'GET' ? get(path!.replace(':id', 'new'), 'new') : post(path!, { id: 'x' }));
      assert.equal(r.status, staff ? 403 : 401, key);
    }
    assert.equal(seen.length + rpcs.length + forms.length, 0);
  }
});
test('an Admin reads each page through the door names the site pages use', async () => {
  const { h, seen, rpcs } = setup({ id: 'a1', role: 'admin' });
  const want: Record<string, string> = { '/admin/listings': 'staff_read:listings', '/admin/logs': 'admin_read:audit', '/admin/email': 'admin_read:outbox', '/admin/payouts': 'admin_read:payout_approvals', '/admin/rewards': 'admin_read:rewards', '/admin/taxes': 'admin_read:taxes', '/admin/terms': 'admin_read:terms_notices' };
  for (const [path, k] of Object.entries(want)) {
    seen.length = 0;
    const r = await h[`GET ${path}`]!(get(path));
    assert.equal(r.status, 200);
    assert.deepEqual(seen.map((s) => `${s.call}:${s.name}`), [k]);
  }
  seen.length = 0; await h['GET /admin/staff']!(get('/admin/staff'));
  assert.deepEqual(seen.map((s) => s.name).sort(), ['pay_terms', 'staff']);
  seen.length = 0; const hl = await h['GET /admin/health']!(get('/admin/health'));
  assert.deepEqual(seen.map((s) => s.name).sort(), ['health', 'help_stuck']);
  assert.deepEqual(((await hl.json()) as { data: { cache: unknown } }).data.cache, { memory: 1 });
  seen.length = 0; await h['GET /admin/seo']!(get('/admin/seo'));
  assert.deepEqual(seen.map((s) => s.name).sort(), ['gsc', 'seo']);
  await h['GET /admin/settings']!(get('/admin/settings'));
  assert.deepEqual(rpcs.at(-1), { fn: 'admin_email_rules_read', args: { p_by: 'a1' } });
  await h['GET /admin/self-healing']!(get('/admin/self-healing'));
  assert.deepEqual(rpcs.at(-1), { fn: 'heal_status', args: { p_by: 'a1' } });
});
test('the KPI week is read only as a date, and the staff id is the session\'s', async () => {
  const { h, seen } = setup({ id: 'a1', role: 'admin' });
  await h['GET /admin/kpis']!(get('/admin/kpis?week=2026-11-30')); assert.equal(seen.at(-1)!.p!.week, '2026-11-30');
  await h['GET /admin/kpis']!(get('/admin/kpis?week=drop table')); assert.equal(seen.at(-1)!.p!.week, '');
});
test('a listing: bad ids are 404, new is allowed, feeds and owners come with it', async () => {
  const { h, seen } = setup({ id: 'a1', role: 'admin' });
  assert.equal((await h['GET /admin/listings/:id']!(get('/admin/listings/zzz', 'zzz'))).status, 404);
  assert.equal(seen.length, 0);
  const id = '0123456789abcdef0123456789abcdef0123';
  assert.equal(id.length, 36);
  const r = await h['GET /admin/listings/:id']!(get(`/admin/listings/${id}`, id));
  assert.equal(r.status, 200);
  assert.deepEqual(seen.map((s) => s.name), ['listing', 'feeds', 'owners']);
  seen.length = 0; await h['GET /admin/listings/:id']!(get('/admin/listings/new', 'new'));
  assert.deepEqual(seen.map((s) => s.name), ['listing']);
  assert.equal(seen[0]!.p!.id, '00000000-0000-0000-0000-000000000000');
});
test('writes call the same door name and call type as the site action, and ignore any person in the body', async () => {
  const site: Record<string, string> = {
    'POST /admin/listings/save': 'admin_do:listing_save', 'POST /admin/listings/owner': 'admin_do:listing_owner', 'POST /admin/listings/feeds/add': 'staff_do:feed_add', 'POST /admin/listings/feeds/remove': 'staff_do:feed_remove',
    'POST /admin/settings/set': 'admin_do:setting_set', 'POST /admin/staff/pay': 'admin_do:staff_pay_set', 'POST /admin/taxes/save': 'admin_do:tax_save', 'POST /admin/terms/publish': 'admin_do:terms_publish',
    'POST /admin/rewards/tier': 'admin_do:rewards_tier', 'POST /admin/rewards/action': 'admin_do:rewards_action', 'POST /admin/rewards/adjust': 'admin_do:rewards_adjust',
    'POST /admin/payouts/switch': 'admin_do:payout_switch', 'POST /admin/payouts/bank-verify': 'admin_do:payout_bank_verify', 'POST /admin/payouts/approve': 'admin_do:payout_approve',
    'POST /admin/seo/city': 'admin_do:city_set', 'POST /admin/seo/facts': 'admin_do:place_facts', 'POST /admin/seo/disconnect': 'admin_do:gsc_disconnect',
    'POST /admin/health/owner-step': 'admin_do:owner_step', 'POST /admin/health/bug-close': 'admin_do:bug_close'
  };
  assert.deepEqual(Object.keys(WRITES).sort(), Object.keys(site).sort());
  const { h, seen } = setup({ id: 'a1', role: 'admin' });
  for (const [key, want] of Object.entries(site)) {
    seen.length = 0;
    const r = await h[key]!(post(key.split(' ')[1]!, { id: 'i1', key: 'k', value: '1', staff_id: 'someone', p_staff: 'evil', staff: 'evil' }));
    assert.equal(r.status, 200, key);
    assert.equal(`${seen[0]!.call}:${seen[0]!.name}`, want);
    assert.ok(!('p_staff' in seen[0]!.p!) && !('staff' in seen[0]!.p!), key);
  }
});
test('listing save reads booleans like the form: only an on switch is true', async () => {
  const { h, seen } = setup({ id: 'a1', role: 'admin' });
  await h['POST /admin/listings/save']!(post('/admin/listings/save', { title: '  Loft ', price: 120, available: true, is_sample: false }));
  const p = seen[0]!.p!;
  assert.equal(p.title, 'Loft'); assert.equal(p.price, '120'); assert.equal(p.available, true); assert.equal(p.is_sample, false); assert.equal(p.featured, false);
});
test('a setting must be JSON, as on the site, and nothing is saved otherwise', async () => {
  const { h, seen } = setup({ id: 'a1', role: 'admin' });
  const bad = await h['POST /admin/settings/set']!(post('/admin/settings/set', { key: 'fee', value: 'text without quotes' }));
  assert.equal(bad.status, 400);
  assert.match(((await bad.json()) as { error: string }).error, /valid JSON/);
  assert.equal(seen.length, 0);
  await h['POST /admin/settings/set']!(post('/admin/settings/set', { key: 'fee', value: '{"a":1}' }));
  assert.deepEqual(seen[0]!.p, { key: 'fee', value: { a: 1 } });
});
test('rewards and payouts: numbers and switches read as the site reads them', async () => {
  const { h, seen } = setup({ id: 'a1', role: 'admin' });
  await h['POST /admin/rewards/adjust']!(post('x', { email: 'g@x.test', points: '-50', reason: 'Goodwill' }));
  assert.deepEqual(seen.at(-1)!.p, { email: 'g@x.test', points: -50, reason: 'Goodwill' });
  await h['POST /admin/payouts/switch']!(post('x', { on: 'true' })); assert.deepEqual(seen.at(-1)!.p, { on: true });
  await h['POST /admin/payouts/switch']!(post('x', { on: false })); assert.deepEqual(seen.at(-1)!.p, { on: false });
});
test('self-healing and email rules use the signed-in Admin id', async () => {
  const { h, rpcs } = setup({ id: 'a1', role: 'admin' });
  await h['POST /admin/self-healing/resolve']!(post('x', { incident: 'i', note: ' done ', p_by: 'evil' }));
  assert.deepEqual(rpcs.at(-1), { fn: 'heal_resolve', args: { p_by: 'a1', p: { incident: 'i', note: 'done' } } });
  const t = await h['POST /admin/self-healing/toggle']!(post('x', { id: 'p', enabled: true }));
  assert.equal(((await t.json()) as { data: { message: string } }).data.message, 'Switched on.');
  await h['POST /admin/settings/email-rule']!(post('x', { template: 'staff_x', mode: '' }));
  assert.deepEqual(rpcs.at(-1), { fn: 'admin_email_rule_set', args: { p_by: 'a1', p: { template: 'staff_x', mode: null } } });
});
test('academy and investor writes become the same form fields the site sends', async () => {
  const { h, forms } = setup({ id: 'a1', role: 'admin' });
  await h['POST /admin/academy/save']!(post('x', { op: 'settings', pass_pct: 80, gate: true }));
  assert.equal(forms[0]!.f.get('op'), 'settings'); assert.equal(forms[0]!.f.get('pass_pct'), '80'); assert.equal(forms[0]!.f.get('gate'), 'on');
  const r = await h['POST /admin/investors/save-document']!(post('x', { title: 'Q4', kind: 'x', link_url: 'https://a.test', staff: 'evil' }));
  assert.equal(r.status, 200);
  assert.equal(forms[1]!.op, 'saveDocument'); assert.equal(forms[1]!.f.get('link_url'), 'https://a.test'); assert.equal(forms[1]!.f.get('staff'), null);
});
test('break-glass is public, needs both fields, and passes a refusal through', async () => {
  const { h } = setup(null);
  assert.deepEqual(((await (await h['GET /admin/break-glass']!(get('/admin/break-glass'))).json()) as { data: unknown }).data, { hub_up: false });
  assert.equal((await h['POST /admin/break-glass/sign-in']!(post('x', { password: 'good' }))).status, 400);
  assert.equal((await h['POST /admin/break-glass/sign-in']!(post('x', { password: 'bad', code: '123456' }))).status, 403);
  const ok = await h['POST /admin/break-glass/sign-in']!(post('x', { password: 'good', code: '123456' }));
  assert.equal(((await ok.json()) as { data: { expires_in_minutes: number } }).data.expires_in_minutes, 30);
});
