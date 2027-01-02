import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHandlers, type Deps } from './handlers.ts';
import { ROUTES } from '../../../features/mobile/routes/account.ts';
import { matchRoute } from '../../../features/mobile/contract.ts';
import { accountDigits, investorBearer, investorLinkToken } from './pure.ts';

const SESSION = 'a'.repeat(64), INV = 'B'.repeat(43), LISTING = '11111111-1111-4111-8111-111111111111';
type Call = { fn: string; args: Record<string, unknown> };
function setup(answers: Record<string, unknown> = {}) {
  const calls: Call[] = [], removed: string[] = [], uploads: string[] = [];
  const d: Deps = {
    rpc: async (fn, args = {}) => { calls.push({ fn, args }); const a = fn in answers ? answers[fn] : {}; if (a instanceof Error) throw a; return (typeof a === 'function' ? (a as (x: unknown) => unknown)(args) : a) as never; },
    upload: async (f, prefix) => { uploads.push(prefix); if (f.name === 'bad.txt') throw new (await import('./pure.ts')).Problem('Use a photo (JPG or PNG).'); return { key: `${prefix}/${f.name}`, content_type: 'image/png', bytes: f.size }; },
    removeFiles: async (k) => { removed.push(...k); },
    emailChange: async (session, email) => { calls.push({ fn: 'email_change', args: { session, email } }); }, encryptDigits: async (x) => `enc:${x}`, last4: (x) => x.slice(-4), thumbs: async () => ({ slug: {}, title: {} }), normalisePhone: (r) => (/^\d{10}$/.test(r) ? `+1${r}` : null),
    owed: async (_s, n) => (n === null ? [{ key: 'stay:BK-10001', title: 'The rest of your stay at Test Loft', cents: 11300 }] : []),
    payOwed: async (_s, key) => { if (key === 'stay:BK-9999') throw new Error('provider'); return `/pay/card/x?k=${key}`; },
    tip: async (s, t) => { if (t.number === 'BK-9999') throw new Error('not-open'); return { url: `/pay/card/x?n=${t.number}` }; },
    chargeKit: async (s, c) => (c === 'BKC-1000' ? { name: 'kit.pdf', b64: 'AAA' } : null),
    evidence: async (s, id) => (id === LISTING ? { content_type: 'image/png', b64: 'AAA' } : null),
    photo: async (s, id) => (id === LISTING ? { content_type: 'image/png', b64: 'AAA' } : null),
    ownerFile: async (_s, id) => (id === LISTING ? { content_type: 'application/pdf', b64: 'AAA' } : null),
    photoEdit: async () => null,
    paper: { stay: async (_s, kind) => ({ name: `${kind}.pdf`, b64: 'AAA' }), statement: async () => ({ name: 's.pdf', b64: 'AAA' }), year: async (_y, csv) => ({ name: csv ? 'y.csv' : 'y.pdf', content_type: csv ? 'text/csv' : 'application/pdf', b64: 'AAA' }) },
    hold: async (_s, n, how) => (n === 'BK-9999' ? { refused: true } : how === 'same' ? { done: true } : { url: `/pay/card/h?back=${n}&hold=1` }),
    payoutSetup: async (_w, back) => `https://pay.example/setup?back=${back}`, payoutRefresh: async () => undefined,
    qr: () => ['101', '010', '101'], qrAddress: (slug) => `https://boook.ca/q/${slug}`, ipKey: async () => 'k', foldEmail: (v) => (typeof v === 'string' && /@/.test(v) ? v.toLowerCase() : ''),
    investor: { start: async () => undefined, use: async (t) => (t === 'C'.repeat(43) ? INV : null), me: async (s) => (s === INV ? { name: 'Ina' } : null), library: async () => ({ kinds: [] }), feed: () => [], read: async () => undefined,
      file: async (_s, item) => (item === LISTING ? { kind: 'pdf', url: 'https://boook.ca/investor/file/x', title: 'Plan' } : null), end: async () => undefined }
  };
  const h = buildHandlers(d);
  const me = { id: 'cust-1', name: 'Gina', email: 'g@example.test', phone: null, kind: 'guest' };
  async function call(key: string, o: { id?: string; body?: unknown; form?: FormData; auth?: string | null; signedIn?: boolean } = {}) {
    const [method, path] = key.split(' ');
    const headers: Record<string, string> = {};
    if (o.auth !== null) headers.authorization = `Bearer ${o.auth ?? SESSION}`;
    const init: RequestInit = { method, headers };
    if (method === 'GET') { /* no body */ } else if (o.form) init.body = o.form; else if (o.body !== undefined) { init.body = JSON.stringify(o.body); headers['content-type'] = 'application/json'; }
    const req = new Request(`https://boook.ca/api/m/v1${path}`, init);
    const signedIn = o.signedIn !== false;
    const r = await h[key]!({ req, url: new URL(req.url), id: o.id ?? null, me: signedIn ? me : null, session: signedIn ? SESSION : null, ip: '1.1.1.1' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: r.status, json: (await r.json()) as { ok: boolean; data?: any; error?: string; code?: string } };
  }
  return { call, calls, removed, uploads };
}
const png = (name = 'a.png') => new File([new Uint8Array([137, 80, 78, 71, 1])], name, { type: 'image/png' });

test('every route has a handler, and every handler has a route', () => {
  const keys = new Set(ROUTES.map((r) => `${r.method} ${r.path}`));
  const handlers = new Set(Object.keys(buildHandlers({} as Deps)));
  assert.deepEqual([...keys].sort(), [...handlers].sort());
});
test('every route is reachable through the router and the investor and partner routes are not guest-only', () => {
  for (const r of ROUTES) assert.equal(matchRoute(r.method, r.path.replace(':id', 'BK-10001'))?.route.path, r.path);
  for (const r of ROUTES.filter((x) => /^\/(investor|partner)\//.test(x.path))) assert.equal(r.auth, 'public');
  for (const r of ROUTES.filter((x) => !/^\/(investor|partner)\//.test(x.path))) assert.equal(r.auth, 'guest');
});

test('profile fix passes the person from the session, never the body', async () => {
  const t = setup();
  const r = await t.call('POST /account/fix', { body: { fix: 'name', value: ' Gina Lee ', p_session: 'x', customer: 'other' } });
  assert.equal(r.json.ok, true);
  assert.deepEqual(t.calls[0], { fn: 'account_fix', args: { p_session: SESSION, p: { fix: 'name', value: 'Gina Lee' } } });
  assert.equal((await t.call('POST /account/fix', { body: { fix: 'DROP TABLE' } })).status, 400);
});
test('delete needs the word delete', async () => {
  const t = setup();
  assert.equal((await t.call('POST /account/delete', { body: { confirm: 'nope' } })).status, 400);
  assert.equal(t.calls.length, 0);
  assert.equal((await t.call('POST /account/delete', { body: { confirm: 'Delete' } })).json.ok, true);
  assert.equal(t.calls[0]!.fn, 'account_delete');
});
test('the export gathers the person\'s own data only', async () => {
  const t = setup({ account_stays: [{ number: 'BK-10001' }], account_notices: [], account_rewards: { balance: 5 } });
  const r = await t.call('GET /account/export');
  assert.equal(r.json.data.person.email, 'g@example.test');
  assert.deepEqual(r.json.data.stays, [{ number: 'BK-10001' }]);
  assert.ok(t.calls.every((c) => c.args.p_session === SESSION));
});
test('rewards: redeem, cancel, birthday', async () => {
  const t = setup({ account_rewards_redeem: { code: 'RW-1' } });
  assert.equal((await t.call('POST /rewards/redeem', { body: { points: 200.9 } })).json.data.code, 'RW-1');
  assert.equal(t.calls[0]!.args.p_points, 200);
  await t.call('POST /rewards/cancel', { body: { code: 'RW-1' } });
  assert.equal((await t.call('POST /rewards/birthday', { body: { birthday: 'soon' } })).status, 400);
  assert.equal((await t.call('POST /rewards/birthday', { body: { birthday: '1990-05-04' } })).json.ok, true);
  assert.equal((await t.call('GET /account/rewards')).json.ok, true);
});
test('stay routes refuse a bad stay number', async () => {
  const t = setup();
  for (const key of ['GET /stays/:id/more', 'POST /stays/:id/contact', 'POST /stays/:id/chat', 'POST /stays/:id/cancel', 'POST /stays/:id/review', 'POST /stays/:id/tip']) {
    const r = await t.call(key, { id: 'BK-1; drop', body: {} }); assert.equal(r.status, 404, key);
  }
  assert.equal(t.calls.length, 0);
});
test('stay more: loads extras and the monthly check-in only while confirmed', async () => {
  const t = setup({ account_stay: { status: 'confirmed' }, account_stay_plan: null, account_stay_more: { can_review: false }, account_checkin: { visits: [] } });
  const r = await t.call('GET /stays/:id/more', { id: 'BK-10001' });
  assert.deepEqual(r.json.data, { owed: [], more: { can_review: false }, checkin: { visits: [] }, plan: null, steps: [], next: null, ready: [] });
  const u = setup({ account_stay: { status: 'completed' }, account_stay_plan: null, account_stay_more: {} });
  assert.equal((await u.call('GET /stays/:id/more', { id: 'BK-10001' })).json.data.checkin, null);
  const none = setup({ account_stay: null });
  assert.equal((await none.call('GET /stays/:id/more', { id: 'BK-10001' })).status, 404);
});
test('second contact: bad phone is refused before the database', async () => {
  const t = setup();
  assert.equal((await t.call('POST /stays/:id/contact', { id: 'BK-10001', body: { name: 'Sam', phone: '12' } })).status, 400);
  assert.equal(t.calls.length, 0);
  await t.call('POST /stays/:id/contact', { id: 'BK-10001', body: { name: 'Sam', phone: '4165550100' } });
  assert.deepEqual(t.calls[0]!.args.p, { name: 'Sam', phone: '+14165550100' });
});
test('check-in pick, cancel ask, self check, claim, review, chat', async () => {
  const t = setup({ account_review_submit: { google: null } });
  await t.call('POST /stays/:id/checkin-pick', { id: 'BK-10001', body: { visit: 'v1', at: '2027-01-01T15:00:00Z' } });
  await t.call('POST /stays/:id/cancel', { id: 'BK-10001', body: { reason: 'plans changed' } });
  await t.call('POST /stays/:id/self-check', { id: 'BK-10001', body: { step: 'out', note: 'all good' } });
  await t.call('POST /stays/:id/self-check', { id: 'BK-10001', body: { step: 'weird' } });
  assert.equal((await t.call('POST /stays/:id/claim', { id: 'BK-10001', body: { id: 'zz zz' } })).status, 404);
  await t.call('POST /stays/:id/claim', { id: 'BK-10001', body: { id: LISTING, accept: false, text: 'It was already broken' } });
  await t.call('POST /stays/:id/review', { id: 'BK-10001', body: { rating: 5, body: 'Lovely' } });
  await t.call('POST /stays/:id/chat', { id: 'BK-10001', body: { body: 'Hello' } });
  assert.deepEqual(t.calls.map((c) => c.fn), ['account_checkin_pick', 'account_cancel_ask', 'account_self_check', 'account_self_check', 'account_claim_answer', 'account_review_submit', 'account_chat_send']);
  assert.equal(t.calls[2]!.args.p_step, 'out'); assert.equal(t.calls[3]!.args.p_step, 'in');
  assert.equal((t.calls[5]!.args.p as Record<string, string>).rating, '5');
});
test('report a problem: photos are saved, listed with the report, and deleted if the database refuses', async () => {
  const t = setup();
  const f = new FormData(); f.set('category', 'wifi'); f.set('body', 'No wifi at all'); f.set('urgent', 'on'); f.append('photos', png('1.png')); f.append('photos', png('2.png'));
  const r = await t.call('POST /stays/:id/issue', { id: 'BK-10001', form: f });
  assert.equal(r.json.ok, true);
  assert.deepEqual(t.uploads, ['issues/BK-10001', 'issues/BK-10001']);
  const p = t.calls[0]!.args.p as { category: string; urgent: boolean; files: unknown[] };
  assert.equal(p.category, 'wifi'); assert.equal(p.urgent, true); assert.equal(p.files.length, 2);
  const u = setup({ account_issue_add: new Error('refused') });
  await assert.rejects(() => u.call('POST /stays/:id/issue', { id: 'BK-10001', form: f }));
  assert.equal(u.removed.length, 2);
});
test('an upload the server will not take comes back in plain words and keeps nothing', async () => {
  const t = setup();
  const f = new FormData(); f.set('category', 'other'); f.set('body', 'Hello there'); f.append('photos', new File(['x'], 'bad.txt'));
  const r = await t.call('POST /stays/:id/issue', { id: 'BK-10001', form: f });
  assert.equal(r.status, 422); assert.equal(r.json.error, 'Use a photo (JPG or PNG).');
  assert.equal(t.calls.length, 0);
});
test('guest id needs the front; the old files of a refused ID are deleted', async () => {
  const t = setup({ account_id_submit: { old_keys: ['old/1'] } });
  assert.equal((await t.call('POST /stays/:id/guest-id', { id: 'BK-10001', form: new FormData() })).status, 400);
  const f = new FormData(); f.set('front', png('front.png')); f.set('back', png('back.png'));
  assert.equal((await t.call('POST /stays/:id/guest-id', { id: 'BK-10001', form: f })).json.ok, true);
  assert.deepEqual(t.removed, ['old/1']);
});
test('arrival photos: at least one, each recorded', async () => {
  const t = setup();
  assert.equal((await t.call('POST /stays/:id/arrival-photos', { id: 'BK-10001', form: new FormData() })).status, 400);
  const f = new FormData(); f.append('photos', png('1.png')); f.append('photos', png('2.png'));
  await t.call('POST /stays/:id/arrival-photos', { id: 'BK-10001', form: f });
  assert.equal(t.calls.filter((c) => c.fn === 'account_checkin_photo').length, 2);
});
test('still to pay: the list, and one row paid by its key', async () => {
  const t = setup();
  assert.equal((await t.call('GET /owed', {})).json.data[0].cents, 11300);
  assert.equal((await t.call('POST /owed/pay', { body: { key: 'stay:BK-10001' } })).json.data.url, '/pay/card/x?k=stay:BK-10001');
  assert.equal((await t.call('POST /owed/pay', { body: { key: 'offer:abc' } })).status, 404);
  assert.match((await t.call('POST /owed/pay', { body: { key: 'stay:BK-9999' } })).json.error ?? '', /could not open/);
});
test('deposit hold: the same card, another card, a refusal said kindly', async () => {
  const t = setup({});
  assert.equal((await t.call('POST /stays/:id/deposit', { id: 'BK-10001', body: { how: 'same' } })).json.data.url, null);
  assert.equal((await t.call('POST /stays/:id/deposit', { id: 'BK-10001', body: { how: 'other' } })).json.data.url, '/pay/card/h?back=BK-10001&hold=1');
  const r = await t.call('POST /stays/:id/deposit', { id: 'BK-9999', body: { how: 'same' } });
  assert.equal(r.status, 422); assert.match(r.json.error ?? '', /nothing was charged/);
});
test('tip: choices become a payment address; closed card payment is said kindly', async () => {
  const t = setup();
  const r = await t.call('POST /stays/:id/tip', { id: 'BK-10001', body: { pct: 15, note: 'Thanks' } });
  assert.equal(r.json.data.url, '/pay/card/x?n=BK-10001');
  const c = await t.call('POST /stays/:id/tip', { id: 'BK-9999', body: { amount: '10' } });
  assert.equal(c.status, 422); assert.match(c.json.error!, /not open yet/);
});
test('charge upload checks the charge is still open and cleans up when not', async () => {
  const f = new FormData(); f.set('charge', 'BKC-1000'); f.set('label', 'My photo'); f.set('file', png());
  const closed = setup({ account_charge_upload_ok: null });
  const r = await closed.call('POST /charges/upload', { form: f });
  assert.equal(r.status, 422); assert.equal(closed.removed.length, 1);
  const open = setup({ account_charge_upload_ok: 'BKC-1000' });
  assert.equal((await open.call('POST /charges/upload', { form: f })).json.ok, true);
  const bad = new FormData(); bad.set('charge', 'nope'); bad.set('file', png());
  assert.equal((await setup().call('POST /charges/upload', { form: bad })).status, 404);
});
test('charge kit and evidence come from the guest\'s own session', async () => {
  const t = setup();
  assert.equal((await t.call('GET /charges/:id/kit', { id: 'BKC-1000' })).json.data.name, 'kit.pdf');
  assert.equal((await t.call('GET /charges/:id/kit', { id: 'BKC-2000' })).status, 404);
  assert.equal((await t.call('GET /charges/:id/kit', { id: 'x/../y' })).status, 404);
  assert.equal((await t.call('GET /evidence/:id', { id: LISTING })).json.data.content_type, 'image/png');
  assert.equal((await t.call('GET /evidence/:id', { id: 'nope' })).status, 404);
});

test('owner reads pass the session and nothing else', async () => {
  const t = setup({ owner_stays: [], owner_payouts: { payouts: [] }, owner_bank: { holder: 'G', last4: '1234', verified: true } });
  for (const key of ['GET /owner/stays', 'GET /owner/documents', 'GET /owner/statements', 'GET /owner/updates']) await t.call(key);
  const p = await t.call('GET /owner/payouts');
  assert.deepEqual(p.json.data, { payouts: [], bank: { holder: 'G', last4: '1234', verified: true } });
  assert.deepEqual(t.calls.map((c) => c.fn).slice(0, 4), ['owner_stays', 'owner_documents', 'owner_statements', 'owner_notices']);
  assert.ok(t.calls.every((c) => Object.keys(c.args).every((k) => k === 'p_session')));
});
test('bank: the number is encrypted here and only the last four digits go with it', async () => {
  const t = setup();
  assert.equal((await t.call('POST /owner/bank', { body: { holder: 'Gina', institution_no: '004', transit_no: '12345', account_no: '12' } })).status, 400);
  assert.equal((await t.call('POST /owner/bank', { body: { holder: 'Gina', institution_no: '004', transit_no: '12345', account_no: '1234 5678 90' } })).json.ok, true);
  const p = t.calls[0]!.args.p as Record<string, string>;
  assert.equal(p.account_no, 'enc:1234567890'); assert.equal(p.account_last4, '7890');
  assert.ok(!JSON.stringify(t.calls).includes('"1234567890"'));
});
test('payout setup and check', async () => {
  const none = setup({ payout_who: null });
  assert.equal((await none.call('POST /owner/payout-setup')).status, 404);
  const t = setup({ payout_who: { party_id: 'p', email: 'e', account_id: null } });
  assert.match((await t.call('POST /owner/payout-setup')).json.data.url, /^https:\/\/pay\.example\/setup/);
  assert.equal((await t.call('POST /owner/payout-check')).json.ok, true);
});
test('statements: one by id, uuid only', async () => {
  const t = setup({ owner_statement: { id: LISTING } });
  assert.equal((await t.call('GET /owner/statements/:id', { id: LISTING })).json.data.id, LISTING);
  assert.equal((await t.call('GET /owner/statements/:id', { id: 'abc' })).status, 404);
  assert.equal((await setup({ owner_statement: null }).call('GET /owner/statements/:id', { id: LISTING })).status, 404);
});
test('owner updates read and profile save', async () => {
  const t = setup();
  await t.call('POST /owner/updates/read');
  assert.equal((await t.call('POST /owner/profile', { body: { name: 'G', phone: '5', company: '' } })).status, 400);
  await t.call('POST /owner/profile', { body: { name: 'Gina', phone: '4165550100', company: 'Lee Ltd' } });
  assert.deepEqual(t.calls[1]!.args.p, { name: 'Gina', phone: '+14165550100', company: 'Lee Ltd' });
});
test('new property and its cities', async () => {
  const t = setup({ city_options: [{ id: 'toronto', name: 'Toronto' }], owner_property_add: { id: LISTING } });
  assert.equal((await t.call('GET /owner/cities')).json.data[0].id, 'toronto');
  assert.equal((await t.call('POST /owner/properties', { body: { address: '1 King St W, Unit 5', city_id: 'toronto', property_type: 'condo' } })).json.data.id, LISTING);
});
test('owner files: the list, one file or a PDF for a check, opened and taken back only by its id; address suggestions', async () => {
  const t = setup({ owner_files: { files: [], places: [] }, owner_file_add: { id: LISTING }, address_search: [{ label: '1 Example St, Toronto, ON', city_id: 'toronto' }] });
  assert.deepEqual((await t.call('GET /owner/files')).json.data.files, []);
  const f = new FormData(); f.append('file', png('1.png')); f.append('kind', 'insurance'); f.append('expires_on', '2027-12-31');
  assert.equal((await t.call('POST /owner/files', { form: f })).json.data.id, LISTING);
  const add = t.calls.find((c) => c.fn === 'owner_file_add')!.args.p as Record<string, unknown>;
  assert.equal(add.key, 'owner-files/cust-1/1.png'); assert.equal(add.kind, 'insurance'); assert.equal(add.expires_on, '2027-12-31');
  const none = new FormData(); none.append('kind', 'insurance');
  assert.equal((await t.call('POST /owner/files', { form: none })).status, 400);
  assert.equal((await t.call('GET /owner/files/:id', { id: LISTING })).json.data.content_type, 'application/pdf');
  assert.equal((await t.call('GET /owner/files/:id', { id: 'x' })).status, 404);
  await t.call('POST /owner/files/:id/remove', { id: LISTING });
  assert.deepEqual(t.calls.at(-1)!.args.p, { id: LISTING });
  const refused = setup({ owner_file_add: new Error('Choose what the file is.') });
  await refused.call('POST /owner/files', { form: f }).catch(() => undefined);
  assert.deepEqual(refused.removed, ['owner-files/cust-1/1.png']);
  assert.equal((await t.call('GET /owner/addresses')).json.data[0].city_id, 'toronto');
});
test('property: read with steps and referrals when live, save with amenities as a list, submit', async () => {
  const t = setup({ owner_property: { status: 'live', title: 'X' }, owner_stages: { stage: 'live' }, owner_referrals: { scans: 3 } });
  const r = await t.call('GET /owner/properties/:id', { id: LISTING });
  assert.equal(r.json.data.referrals.scans, 3); assert.equal(r.json.data.steps.stage, 'live');
  assert.equal((await t.call('GET /owner/properties/:id', { id: 'nope' })).status, 404);
  await t.call('POST /owner/properties/:id/save', { id: LISTING, body: { title: 'Loft', amenities: ['Wifi', ' Pool ', 4], price: 180, max_guests: 4 } });
  const save = t.calls.find((c) => c.fn === 'owner_property_save')!;
  assert.deepEqual(save.args.p, { id: LISTING, title: 'Loft', description: '', bedrooms: '', beds: '', baths: '', max_guests: '4', amenities: 'Wifi, Pool', house_rules: '', price: '180', owner_min: '', owner_max: '' });
  await t.call('POST /owner/properties/:id/submit', { id: LISTING });
  assert.equal(t.calls.at(-1)!.fn, 'owner_property_submit');
});
test('property photos: up to 20, each recorded; photo change only knows four actions; a removed file is deleted', async () => {
  const t = setup({ owner_photo_change: { removed_key: 'listings/x/1.png' } });
  const f = new FormData(); f.append('photos', png('1.png')); f.append('photos', png('2.png'));
  assert.equal((await t.call('POST /owner/properties/:id/photos', { id: LISTING, form: f })).json.ok, true);
  assert.equal(t.calls.filter((c) => c.fn === 'owner_photo_add').length, 2);
  assert.equal((await t.call('POST /owner/properties/:id/photo-change', { id: LISTING, body: { photo_id: 'p', action: 'explode' } })).status, 400);
  await t.call('POST /owner/properties/:id/photo-change', { id: LISTING, body: { photo_id: 'p', action: 'remove' } });
  assert.deepEqual(t.removed, ['listings/x/1.png']);
});
test('an owner photo comes through the session and only for a uuid', async () => {
  const t = setup();
  assert.equal((await t.call('GET /owner/photos/:id', { id: LISTING })).json.data.content_type, 'image/png');
  assert.equal((await t.call('GET /owner/photos/:id', { id: 'x' })).status, 404);
  assert.equal((await t.call('GET /owner/photos/:id', { id: '22222222-2222-4222-8222-222222222222' })).status, 404);
});
test('own stay, cancel own stay, take offline', async () => {
  const t = setup();
  await t.call('POST /owner/properties/:id/own-stay', { id: LISTING, body: { check_in: '2027-02-01', check_out: '2027-02-03', guests: 2 } });
  await t.call('POST /owner/properties/:id/own-stay-cancel', { id: LISTING, body: { id: 'abc' } });
  await t.call('POST /owner/properties/:id/offline', { id: LISTING, body: { from: '2027-03-01', to: '', reason: 'Repairs' } });
  assert.deepEqual(t.calls.map((c) => c.fn), ['owner_own_stay', 'owner_own_stay_cancel', 'owner_offline_ask']);
  assert.deepEqual((t.calls[0]!.args.p as Record<string, string>).guests, '2');
});
test('the QR sign gives the address and module rows', async () => {
  const t = setup({ owner_property: { title: 'Loft', slug: 'loft-1', status: 'hidden' } });
  const r = await t.call('GET /owner/properties/:id/sign', { id: LISTING });
  assert.deepEqual(r.json.data, { title: 'Loft', live: false, address: 'https://boook.ca/q/loft-1', rows: ['101', '010', '101'] });
});

test('partner: the id and key are checked in shape before the database, and a wrong key is not found', async () => {
  const key = 'f'.repeat(64);
  const t = setup({ partner_portal: { name: 'Pat' } });
  assert.equal((await t.call('POST /partner/portal', { signedIn: false, auth: null, body: { id: LISTING, key: 'short' } })).status, 404);
  assert.equal(t.calls.length, 0);
  assert.equal((await t.call('POST /partner/portal', { signedIn: false, auth: null, body: { id: LISTING, key } })).json.data.name, 'Pat');
  assert.equal((await setup({ partner_portal: null }).call('POST /partner/portal', { signedIn: false, auth: null, body: { id: LISTING, key } })).status, 404);
  await t.call('POST /partner/sign', { signedIn: false, auth: null, body: { id: LISTING, key, name: 'Pat Lee', agree: true, sha256: 'abc' } });
  assert.deepEqual(t.calls.at(-1)!.args, { p_id: LISTING, p_key: key, p_name: 'Pat Lee', p_agree: true, p_sha: 'abc', p_ip_key: 'k' });
  const s = setup({ payout_who: { party_id: 'p', email: 'e', account_id: null } });
  assert.match((await s.call('POST /partner/payout-setup', { signedIn: false, auth: null, body: { id: LISTING, key } })).json.data.url, new RegExp(`/partners/portal/${LISTING}/${key}`));
  assert.equal((await s.call('POST /partner/payout-check', { signedIn: false, auth: null, body: { id: LISTING, key } })).json.ok, true);
});

test('investor: sign-in start answers the same for any address; link trades for a session; bad link refused', async () => {
  const t = setup();
  assert.equal((await t.call('POST /investor/start', { signedIn: false, auth: null, body: { email: 'nope' } })).status, 400);
  assert.equal((await t.call('POST /investor/start', { signedIn: false, auth: null, body: { email: 'Ina@Example.test' } })).json.data.sent, true);
  const good = await t.call('POST /investor/link', { signedIn: false, auth: null, body: { link: `https://boook.ca/investor/in/${'C'.repeat(43)}` } });
  assert.equal(good.json.data.token, INV);
  assert.equal((await t.call('POST /investor/link', { signedIn: false, auth: null, body: { link: `https://boook.ca/investor/in/${'D'.repeat(43)}` } })).status, 422);
  assert.equal((await t.call('POST /investor/link', { signedIn: false, auth: null, body: { link: 'junk' } })).status, 400);
});
test('investor routes need the investor\'s own token, and a guest token does not open them', async () => {
  const t = setup();
  assert.equal((await t.call('GET /investor/portal', { signedIn: false, auth: null })).status, 401);
  assert.equal((await t.call('GET /investor/portal', { signedIn: false, auth: 'a'.repeat(64) })).status, 401);
  assert.equal((await t.call('GET /investor/portal', { signedIn: false, auth: 'E'.repeat(43) })).status, 401);
  const r = await t.call('GET /investor/portal', { signedIn: false, auth: INV });
  assert.deepEqual(Object.keys(r.json.data), ['me', 'library', 'feed']);
  assert.equal((await t.call('POST /investor/read', { signedIn: false, auth: INV })).json.ok, true);
  assert.equal((await t.call('GET /investor/documents/:id', { signedIn: false, auth: INV, id: LISTING })).json.data.kind, 'pdf');
  assert.equal((await t.call('GET /investor/documents/:id', { signedIn: false, auth: INV, id: 'x' })).status, 404);
  assert.equal((await t.call('POST /investor/sign-out', { signedIn: false, auth: INV })).json.ok, true);
});
test('pure readers', () => {
  assert.equal(investorBearer(`Bearer ${INV}`), INV);
  assert.equal(investorBearer(`Bearer ${'a'.repeat(64)}`), null);
  assert.equal(investorLinkToken(`${INV}`), INV);
  assert.equal(investorLinkToken('https://boook.ca/investor/in/short'), null);
  assert.equal(accountDigits('12-34'), null);
  assert.equal(accountDigits('1234 5678'), '12345678');
});

test('a stay answers the same steps, next thing and changes as the site', async () => {
  const stay = { status: 'confirmed', check_in: '2027-01-03', check_out: '2027-01-06', paid_at: 'x', signed_at: 'x', checkin: null, checkin_opens_at: '2027-01-01T05:00:00Z', offer: { token: 't' }, listing: { check_in_time: '16:00', check_out_time: '11:00' } };
  const plan = { balance_cents: 0, offer_token: 't', in_time: '16:00', out_time: '11:00', reviewed: false, has_phone: true, has_second_contact: false, asks: [{ id: LISTING, status: 'asked', kind: 'extend', want_date: '2027-01-08', want_time: null }] };
  const t = setup({ account_stay: stay, account_stay_ops: { id_required: true, id_status: null }, account_stay_plan: plan });
  const d = (await t.call('GET /stays/:id/more', { id: 'BK-10001' })).json.data;
  assert.equal(d.steps.find((s: { state: string }) => s.state === 'now').key, 'id'); assert.equal(d.next.go, 'id');
  assert.equal(d.plan.asks[0].what, 'Stay to Jan 8, 2027'); assert.deepEqual(d.plan.late[0], ['11:30', '11:30 a.m.']); assert.equal(d.ready.length > 2, true);
  assert.ok(t.calls.every((c) => c.args.p_session === SESSION));
});
test('asks, the house guide and papers go through the guest\'s own session', async () => {
  const t = setup({ account_ask_accept: { offer_token: 't', amount_cents: 47600 }, account_house_guide: null, account_stay: { number: 'BK-10001' }, account_stay_plan: { balance_cents: 0 } });
  assert.equal((await t.call('POST /stays/:id/ask', { id: 'BK-10001', body: { kind: 'extend', check_out: '2027-01-08' } })).json.ok, true);
  assert.deepEqual(t.calls[0]!.args.p, { kind: 'extend', check_out: '2027-01-08', time: '', note: '' });
  assert.equal((await t.call('POST /stays/:id/extend-quote', { id: 'BK-10001', body: { check_out: 'soon' } })).status, 400);
  assert.equal((await t.call('POST /stays/:id/ask-accept', { id: 'BK-10001', body: { id: LISTING } })).json.data.amount_cents, 47600);
  assert.equal((await t.call('GET /stays/:id/house-guide', { id: 'BK-10001' })).status, 404);
  assert.equal((await t.call('GET /stays/:id/receipt', { id: 'BK-10001' })).json.data.name, 'receipt.pdf');
  assert.equal((await t.call('GET /stays/:id/agreement', { id: 'nope' })).status, 404);
});
test('the owner reads the month, the numbers and the year, for their own property', async () => {
  const t = setup({ owner_performance: { today: '2026-12-24', months: [{ month: '2026-12', nights: 31, available: 20, booked: 10, revenue_cents: 200000 }], next90: { available: 90, booked: 9, revenue_cents: 90000 } }, owner_year: { year: 2026 } });
  const p = (await t.call('GET /owner/performance')).json.data;
  assert.equal(p.total.occupancy, 0.5); assert.equal(p.rows.length, 12); assert.equal(p.ahead.nightly_cents, 10000);
  assert.equal((await t.call('GET /owner/year/:id', { id: '2026' })).json.data.name, 'y.pdf');
  assert.equal((await t.call('GET /owner/year/:id', { id: 'all' })).status, 404);
  await t.call('POST /owner/properties/:id/house-guide', { id: LISTING, body: { wifi_name: 'Loft', listing_id: 'other' } });
  assert.equal((t.calls.at(-1)!.args.p as { listing_id: string }).listing_id, LISTING);
});

test('another sign-in email: the address is folded, both links are asked for, and the open change is read', async () => {
  const t = setup({ account_email_state: { email: 'new@example.test', old_done: false, new_done: true } });
  await t.call('POST /account/email', { body: { email: 'NEW@example.test' } });
  assert.deepEqual(t.calls.at(-1), { fn: 'email_change', args: { session: SESSION, email: 'new@example.test' } });
  const r = await t.call('GET /account/email'); assert.equal(r.json.data.email, 'new@example.test');
});
