import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ACTIONS, MONEY_ACTIONS, pressable, readParams, roleOk } from './actions.ts';
import { rowsOf } from './pages.ts';
import { allowed, matchPage, menuFor, openable, PAGES, TABS } from './access.ts';
import { ROLES, type Act, type Block, type Doc, type Role } from './doc.ts';
import { REGISTRY } from './pages4.ts';
import { agentsDoc } from './agents.ts';

const APP = join(import.meta.dirname, '../../../app/staff');
function pageRoutes(dir = APP, base = '/staff'): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...pageRoutes(p, `${base}/${n}`));
    else if (n === 'page.tsx') out.push(base);
  }
  return out;
}
const SPECIAL = new Set(['inbox', 'mail_customer', 'lead_call', 'learn_quiz', 'learn_seen']);
function walk(blocks: Block[], f: (a: Act, where: string) => void): void {
  for (const b of blocks) {
    if (b.t === 'card') walk(b.body, f);
    else if (b.t === 'form') f(b.act, 'form');
    else if (b.t === 'acts') b.items.forEach((a) => f(a, 'acts'));
    else if (b.t === 'list') b.items.forEach((i) => (i.acts ?? []).forEach((a) => f(a, 'item')));
  }
}
const acts = (d: Doc): Act[] => { const o: Act[] = []; walk(d.blocks, (a) => o.push(a)); (d.pull ?? []).forEach((p) => p.act && o.push(p.act)); return o; };

test('every staff page of the site has a screen rule, and the rules name no page the site lacks', () => {
  const site = pageRoutes().filter((r) => r !== '/staff/no-access'); // the refused answer of the site: the app has its own
  assert.equal(site.length, 68);
  for (const r of site) {
    const sample = r.replace(/\[id\]/g, '11111111-1111-1111-1111-111111111111').replace('[slug]', 'welcome');
    if (r === '/staff/academy/[slug]' && !matchPage(sample)) assert.fail(r);
    assert.ok(matchPage(sample), `no rule for ${r}`);
  }
  const rules = PAGES.map((p) => p.pattern).sort();
  assert.deepEqual(rules.filter((p) => !site.includes(p)), []);
});
test('a rule exists with a builder for every page except the kit-drawn learn pages', () => {
  for (const p of PAGES) if (!['/staff/agents', '/staff/guide', '/staff/academy', '/staff/academy/[slug]'].includes(p.pattern)) assert.ok(REGISTRY[p.pattern], `no builder for ${p.pattern}`);
});
test('role gating matches the site: pages of other roles are refused, crew only reach their pages', () => {
  const can = (role: Role, path: string) => { const m = matchPage(path); return !!m && allowed(m.rule, role); };
  assert.equal(can('sales', '/staff/money'), false); assert.equal(can('finance', '/staff/money'), true); assert.equal(can('admin', '/staff/approvals'), true); assert.equal(can('finance', '/staff/approvals'), false);
  assert.equal(can('operations', '/staff/expenses'), true); assert.equal(can('guest_support', '/staff/expenses'), false); assert.equal(can('sales', '/staff/inbox'), true); assert.equal(can('finance', '/staff/inbox'), false);
  assert.equal(can('finance', '/staff/owners/onboarding'), false); assert.equal(can('sales', '/staff/owners/onboarding'), true); assert.equal(can('finance', '/staff/owners/11111111-1111-1111-1111-111111111111'), true);
  const crew = ROLES.filter((r) => r === 'crew');
  const reach = PAGES.filter((p) => crew.every((r) => allowed(p, r))).map((p) => p.pattern).sort();
  assert.deepEqual(reach, ['/staff/academy', '/staff/agents', '/staff/academy/[slug]', '/staff/alerts', '/staff/bug', '/staff/bug-reports', '/staff/checkins', '/staff/checkins/[id]', '/staff/crew-plan', '/staff/daily', '/staff/guide', '/staff/meetings', '/staff/pay', '/staff/supplies', '/staff/turnovers', '/staff/turnovers/[id]'].sort());
  assert.equal(matchPage('/admin/staff'), null); assert.equal(matchPage('/staff/nope'), null); assert.equal(matchPage('/staff/requests/../x'), null);
});
test('every tab opens a page its own role may open, and More lists only allowed pages', () => {
  for (const role of ROLES) {
    for (const t of TABS[role]) { const m = matchPage(t.path); assert.ok(m && allowed(m.rule, role), `${role} tab ${t.path}`); }
    for (const x of menuFor(role)) { const m = matchPage(x.path); assert.ok(m && allowed(m.rule, role)); }
  }
  assert.ok(menuFor('admin').length > menuFor('sales').length);
});
test('writes: only listed keys reach the door, types are enforced, role and money flags are set', () => {
  const r = readParams(ACTIONS.refund!, { id: 'x', amount: 12.5, note: 'n', staff_id: 'evil', customer_id: 'evil' });
  assert.ok(r.ok); assert.deepEqual(r.p, { id: 'x', amount: '12.5', note: 'n' });
  const c = readParams(ACTIONS.commission_pay!, { ids: ['not-a-uuid'], method: 'bank', reference: 'r' }); assert.equal(c.ok, false);
  const ok = readParams(ACTIONS.stay_cancel!, { id: 'x', reason: 'r', by_us: 'on' }); assert.ok(ok.ok && ok.p.by_us === true);
  const ck = readParams(ACTIONS.checkin_complete!, { id: 'x', checklist: { 'Door locked': true, bad: 'yes' }, damage_found: true }); assert.ok(ck.ok && ck.p.op === 'complete'); assert.deepEqual((ck.p.checklist as object), { 'Door locked': true });
  assert.equal(roleOk(ACTIONS.refund!, 'sales'), false); assert.equal(roleOk(ACTIONS.refund!, 'finance'), true); assert.equal(roleOk(ACTIONS.refund_decide!, 'finance'), false);
  assert.equal(roleOk(ACTIONS.turnover_done!, 'crew'), true); assert.equal(roleOk(ACTIONS.booking_status!, 'crew'), false);
  for (const k of ['refund', 'payment_manual', 'deposit_release', 'charge_decide', 'commission_pay', 'refund_decide', 'payroll', 'payout_manual', 'payout_awx_release', 'ledger_entry']) assert.ok(MONEY_ACTIONS.includes(k), k);
  for (const [k, s] of Object.entries(ACTIONS)) { assert.ok(['staff_do', 'admin_do'].includes(s.call), k); if (s.call === 'admin_do') assert.deepEqual(s.roles, ['admin'], k); }
});
test('reader mapping: every read is a door read name the site pages use', () => {
  const SITE = new Set(['accounts', 'customer_merge', 'agreements', 'invoices', 'mail_aside', 'bank_receipts', 'lead_followups', 'my_day', 'campaigns', 'campaign', 'send_switches', 'meetings', 'sign_docs', 'sign_doc', 'crew_plan', 'supplies', 'sourcing', 'pricing', 'records', 'stay_asks', 'house_guide', 'accounting', 'activity', 'alerts', 'approvals', 'availability', 'bug_reports', 'calendar', 'charges', 'checkin_queue', 'checkin_visit', 'commissions', 'company', 'deposits', 'expenses', 'id_queue', 'inbox', 'issue', 'issues', 'lead', 'leads', 'listing_review', 'listings', 'maintenance', 'money', 'my_pay', 'now', 'owner', 'owner_board', 'owners', 'partners', 'payouts', 'payroll', 'referrals', 'requests', 'reviews', 'scripts', 'search', 'occupancy', 'social', 'statement', 'statements', 'stay', 'tasks', 'thread', 'tips', 'today', 'turnover', 'turnovers', 'unanswered', 'visitors', 'drive_imports', 'lead_hold', 'lead_box', 'lead_call', 'data_checks', 'supply']);
  const c = { role: 'admin' as Role, id: '11111111-1111-1111-1111-111111111111', q: { in: '2026-01-01', out: '2026-01-03' }, me: 'me' };
  for (const [pattern, page] of Object.entries(REGISTRY)) for (const r of page.reads(c)) assert.ok(SITE.has(r.name), `${pattern} reads ${r.name}`);
  assert.deepEqual(REGISTRY['/staff/requests/[id]']!.reads(c).map((r) => r.name), ['stay', 'charges', 'listings', 'stay_asks']);
  assert.deepEqual(REGISTRY['/staff/requests/[id]']!.reads({ ...c, role: 'finance' }).map((r) => r.name), ['stay', 'charges', 'stay_asks']);
  assert.deepEqual(REGISTRY['/staff/requests']!.reads({ ...c, q: { status: 'confirmed' } })[0], { key: 'r', name: 'requests', p: { status: 'confirmed' } });
  assert.deepEqual(REGISTRY['/staff/requests']!.reads({ ...c, q: { status: 'bogus' } })[0]!.p, {});
  assert.equal(REGISTRY['/staff/leads/[id]']!.reads(c)[1]!.write, true);
});

const stay = (status: string, role: Role) => ({ id: '11111111-1111-1111-1111-111111111111', number: 'BK-1', status, check_in: '2026-02-01', check_out: '2026-02-04', guests: 2, purpose: null, message: 'hi', placed_at: '2026-01-01T12:00:00Z', answered_at: null, estimate_cents: 30000, staff_reply: null,
  listing: { id: 'l', slug: 's', title: 'Loft', max_guests: 4 }, customer: { name: 'Ann', email: 'a@b.co', phone: null, kind: 'guest' }, lead_id: null, conflicts: [], source: 'site', total_cents: 30000, signed_at: null, paid_at: null, paid_cents: 10000, cancel_reason: null, secondary_contact: null, role,
  quote: { lines: [{ code: 'n', label: '3 nights', amount_cents: 30000 }], total_cents: 30000, deposit_cents: 20000 }, cancel: { days_before: 10, refund_pct: 50, refund_cents: 5000, paid_cents: 10000 }, checkin_open: false,
  ops: { rewards: null, sales: null, helped: [], sales_people: [], turnover: null, charges: [], hold_cents: null, capture_limit_cents: 0, guest_id: null, claims: [], issues: [], id_required: false }, offers: [], signature: null,
  payments: [{ id: 'p1', kind: 'deposit_hold', method: 'card', amount_cents: 20000, captured_cents: 0, status: 'held', provider: 'x', note: null, at: '2026-01-02T12:00:00Z', by: null }], notes: [] });
test('screen logic: the stay page shows the right buttons per role and only known writes', () => {
  const build = (role: Role) => REGISTRY['/staff/requests/[id]']!.build({ role, id: 'x', q: {}, me: 'me' }, { r: stay('confirmed', role), ch: null, l: [] });
  const fin = build('finance'), sales = build('sales');
  const names = (d: Doc) => acts(d).map((a) => a.do);
  assert.ok(names(fin).includes('refund') && names(fin).includes('payment_manual') && names(fin).includes('deposit_release'));
  assert.ok(!names(sales).includes('refund') && !names(sales).includes('deposit_release'));
  assert.ok(acts(fin).filter((a) => a.do === 'refund' || a.do === 'deposit_release').every((a) => a.money && a.confirm !== undefined || a.do === 'refund'));
  for (const a of [...acts(fin), ...acts(sales)]) assert.ok(ACTIONS[a.do] || SPECIAL.has(a.do), `unknown action ${a.do}`);
  assert.ok(acts(fin).some((a) => a.do === 'booking_status' && a.p?.status === 'confirmed') === false, 'a confirmed stay is not asked to confirm again');
  const req = REGISTRY['/staff/requests/[id]']!.build({ role: 'sales', id: 'x', q: {}, me: 'me' }, { r: stay('requested', 'sales'), ch: null, l: [] });
  assert.ok(acts(req).some((a) => a.do === 'offer_send') && acts(req).some((a) => a.do === 'booking_status' && a.p?.status === 'confirmed'));
  for (const a of acts(req)) assert.ok(ACTIONS[a.do], a.do);
});
test('screen logic: lists carry the site words, filters, empty text and links', () => {
  const d = REGISTRY['/staff/requests']!.build({ role: 'sales', id: null, q: { status: 'confirmed' }, me: 'm' }, { r: [{ id: 'a', number: 'BK-9', status: 'confirmed', check_in: '2026-02-01', check_out: '2026-02-03', guests: 2, placed_at: '2026-01-01T12:00:00Z', estimate_cents: 10000, listing: 'Loft', customer: 'Ann', conflicts: 1 }] });
  assert.equal(d.title, 'Stay requests'); assert.equal(d.search, true); assert.equal(d.pull?.[0]?.go, '/staff/requests/new');
  const chips = d.blocks[0]; assert.ok(chips && chips.t === 'chips' && chips.items.length === 11 && chips.items.find((c) => c.on)?.label === 'confirmed');
  const l = d.blocks[1]; assert.ok(l && l.t === 'list' && l.items[0]!.go === '/staff/requests/a' && l.items[0]!.badges!.some((b) => b.t === 'Dates clash'));
  const inbox = (i: object) => REGISTRY['/staff/inbox']!.build({ role: 'admin', id: null, q: {}, me: 'm' }, { i: { rows: [], more: false, counts: { waiting: 0, mine: 0, link: 0 }, ...i } });
  const none = inbox({}).blocks[1]; assert.ok(none && none.t === 'list' && none.empty === 'Everyone has an answer.');
  const row = inbox({ counts: { waiting: 1, mine: 0, link: 0 }, rows: [{ c: 'lead:1', name: null, channels: ['form'], words: 'Is it free?', ours: false, at: '2026-01-01T12:00:00Z', waits: true, since: '2026-01-01T12:00:00Z', unread: true, linked: false, with: null, guess: 'Ann' }] });
  assert.match(JSON.stringify(row), /"Waiting 1".*"Visitor".*"\/staff\/inbox\?c=lead%3A1".*"May be Ann"/);
  const today = REGISTRY['/staff']!.build({ role: 'admin', id: null, q: {}, me: 'm' }, { t: null });
  assert.equal(today.lead, 'Today did not load this time. The page tries again in a moment.');
});
test('dates are read in words, and field values keep the stored form', () => {
  const d = REGISTRY['/staff/calendar']!.build({ role: 'admin', id: null, q: { in: '2027-01-03' }, me: 'm' }, { c: { from: '2027-01-01', to: '2027-02-12', listings: [] }, o: { day: '2027-01-01', arrivals: [], departures: [], in_house: [], free: [], places: 2 } });
  assert.match(d.lead ?? '', /^Jan 1 to Feb 12, 2027\./); assert.match(JSON.stringify(d.blocks), /"Today, Jan 1, 2027"/); assert.match(JSON.stringify(d.blocks), /"value":"2027-01-03"/);
});
test('screen logic: turnover checklist buttons only while started; crew sees no stay link', () => {
  const t = (status: string, role: Role) => ({ id: 'u', status, due_at: '2026-02-01T12:00:00Z', checklist: [{ item: 'Bins', done: false }], damage_found: false, notes: null, started_at: null, done_at: null, assignee_staff_id: null, assignee: null, booking_id: 'b', number: 'BK-1', booking_status: 'checked_out', check_out: '2026-02-01', check_out_time: '11:00', listing: 'Loft', location: 'Toronto', address: '1 Main', access_code: '1234', access_notes: null, min_photos: 3, photos: [], crew: null, role });
  const run = (status: string, role: Role) => REGISTRY['/staff/turnovers/[id]']!.build({ role, id: 'u', q: {}, me: 'm' }, { t: t(status, role) });
  assert.ok(acts(run('open', 'crew')).some((a) => a.do === 'turnover_start')); assert.ok(!acts(run('open', 'crew')).some((a) => a.do === 'turnover_check'));
  const started = run('started', 'crew'); assert.ok(acts(started).some((a) => a.do === 'turnover_check') && acts(started).some((a) => a.do === 'turnover_done'));
  const json = JSON.stringify(started.blocks); assert.ok(!json.includes('/staff/requests/'));
  assert.ok(JSON.stringify(run('started', 'operations').blocks).includes('/staff/requests/b'));
});

test('a guest who asks for more nights is answered on the stay page', () => {
  const ask = { id: 'a1', kind: 'extend', want_date: '2026-02-06', want_time: null, note: 'Two more please', status: 'asked', lines: [{ label: '2 nights', amount_cents: 20000 }], amount_cents: 20000, staff_note: null, asked_at: '2026-01-05T12:00:00Z', free: true, can_undo: false };
  const d = REGISTRY['/staff/requests/[id]']!.build({ role: 'operations', id: 'x', q: {}, me: 'me' }, { r: stay('confirmed', 'operations'), ch: null, l: [], as: { balance_cents: 0, asks: [ask] } });
  const mine = acts(d).filter((a) => a.do === 'stay_ask');
  assert.deepEqual(mine.map((a) => a.p?.action), ['approve', 'decline']); assert.ok(JSON.stringify(d).includes('Stay to Feb 6, 2026')); assert.ok(roleOk(ACTIONS.stay_ask!, 'operations') && !roleOk(ACTIONS.stay_ask!, 'sales'));
});
test('a stay says Good to go or Not yet, and a hold what it waits for', () => {
  const ready = [{ key: 'sign', label: 'Agreement signed', done: true }, { key: 'id', label: 'Photo ID approved', done: false, hint: 'It is sent from the stay page.', who: 'the guest' }];
  const waits = [{ kind: 'words', label: 'Words about damage', text: 'I broke the lamp', at: '2026-02-01T12:00:00Z', source: 'chat:1' }, { kind: 'owed', label: '$50 is owed' }];
  const draw = (role: Role, status: string, ops: object) => { const r = stay(status, role) as { ops: object; payments: object[] };
    return REGISTRY['/staff/requests/[id]']!.build({ role, id: 'x', q: {}, me: 'me' }, { r: { ...r, payments: [{ id: 'p1', kind: 'deposit_hold', status: 'held', method: 'card', amount_cents: 50000, created_at: '2026-01-01T12:00:00Z' }], ops: { ...r.ops, ...ops } }, ch: null, l: [] }); };
  const before = draw('operations', 'confirmed', { ready, hold_waits: [] });
  assert.match(JSON.stringify(before), /Not yet/); assert.equal(acts(before).find((a) => a.do === 'check_in')?.fields?.[0]?.name, 'reason');
  const good = draw('operations', 'confirmed', { ready: [ready[0]], hold_waits: [] });
  assert.match(JSON.stringify(good), /Good to go/); assert.equal(acts(good).find((a) => a.do === 'check_in')?.fields, undefined);
  const fin = draw('finance', 'completed', { ready: null, hold_waits: waits });
  assert.equal(acts(fin).filter((a) => a.do === 'deposit_clear').length, 1); assert.equal(acts(fin).some((a) => a.do === 'deposit_release'), false);
  assert.equal(acts(draw('admin', 'completed', { ready: null, hold_waits: waits })).find((a) => a.do === 'deposit_release')?.fields?.[0]?.name, 'reason');
  assert.equal(acts(draw('guest_support', 'completed', { ready: null, hold_waits: waits })).some((a) => a.do === 'deposit_clear'), false);
  assert.equal(acts(draw('finance', 'completed', { ready: null, hold_waits: [] })).some((a) => a.do === 'deposit_release'), true);
  const row = { payment_id: 'p1', booking_id: 'b', number: 'BK-1', listing: 'Loft', check_out: '2026-02-01', amount_cents: 50000, held_at: '2026-01-30T12:00:00Z', turnover: 'done', damage_found: false, open_charges: 0, past_check_out: true };
  const list = (blockers: object[]) => JSON.stringify(REGISTRY['/staff/deposits']!.build({ role: 'finance', id: null, q: {}, me: 'me' }, { d: [{ ...row, blockers }] }));
  assert.match(list(waits), /Waits for: Words about damage/); assert.match(list([]), /Ready to release/);
});
test('the new back office screens draw for the roles that may open them, and use only known writes', () => {
  const pricing = { on: false, may_edit: true, listings: [{ id: 'l1', title: 'Loft', status: 'live', rules: 1 }], listing: { id: 'l1', title: 'Loft', price_cents: 20000, weekend_price_cents: null, weekly_discount_pct: 0, monthly_discount_pct: 0, min_nights: 1, owner_min_cents: null, owner_max_cents: null, by_night: true },
    rules: [{ id: 'r1', listing_id: null, listing: null, kind: 'season', name: 'Summer', active: false, words: 'Jul 1 to Aug 31. 20% more', start_date: '2026-07-01', end_date: '2026-08-31', yearly: true, pct: 20, price_cents: null, min_nights: null, nights_from: null, days: null, gap_nights: null, floor_cents: null, ceiling_cents: null }],
    days: [{ night: '2026-07-01', state: 'free', weekend: false, base_cents: 20000, cents: 24000, min_nights: 1, steps: [{ what: 'season', label: 'Summer', from: 20000, to: 24000 }] }], suggestions: [{ key: 'gap', title: 'Fill gaps', why: 'w', will: 'x' }] };
  const plan = { today: '2026-07-01', cap: 480, may_assign: true, first: { id: 'c1', name: 'Cruz', ok: true }, crew: [{ id: 'c1', name: 'Cruz' }], days: [{ day: '2026-07-01', load: [{ name: 'Cruz', jobs: 1, minutes: 500, over: true }], jobs: [{ id: 't1', status: 'open', listing: 'Loft', location: 'Main', number: 'BK-1', check_out: '2026-07-01', late: false, out_at: '2026-07-01T15:00:00Z', due_at: '2026-07-01T20:00:00Z', same_day: true, minutes: 90, basis: 'place', timed: 3, tight: false, assignee_id: null, assignee: null }] }] };
  const supplies = { may_edit: true, places: [{ id: 'l1', title: 'Loft' }], items: [{ id: 'i1', listing_id: null, place: 'Store room', name: 'Soap', unit: 'bottles', count: 1, low_at: 2, buy_note: null, low: true, counted_at: null, counted_by: null }] };
  const records = { total: 1, rows: [{ id: 'b1', number: 'BK-1', status: 'confirmed', place: 'Loft', guest: 'Ann', check_in: '2026-07-01', check_out: '2026-07-03', total_cents: 100, received_cents: 0 }] };
  const quote = { id: 'q1', supplier: 'Example Plumbing', price_terms: null, unit_price: 240, currency: 'CAD', moq: null, lead_time: 'Two days', best: true, ended: false, verified: true };
  const sourcing = { suppliers: [], items: [{ id: 'i1', title: 'Fix the tap, Loft', work: true, spec: null, quantity: null, closed: false, about: { label: 'Fix the tap, Loft', href: '/staff/maintenance?id=m1' }, quotes: [quote, { ...quote, id: 'q2', best: false, verified: false }] }, { id: 'i2', title: 'Old', closed: true, quotes: [] }] };
  const data: Record<string, unknown> = { '/staff/supplier-prices': sourcing, '/staff/pricing': pricing, '/staff/crew-plan': plan, '/staff/supplies': supplies, '/staff/records': records, '/staff/daily': { parts: [{ title: 'Arriving today', url: '/staff/now', count: 1, items: [['BK-1, Loft', '/staff/requests/b1']] }], email_on: true, hour: 7, all_on: true } };
  for (const [path, d] of Object.entries(data)) for (const role of ROLES) {
    if (!allowed(matchPage(path)!.rule, role)) continue;
    const out = REGISTRY[path]!.build({ role, id: null, q: {}, me: 'm' }, { d });
    assert.ok(out.blocks.length > 0, path);
    for (const a of acts(out)) assert.ok(ACTIONS[a.do], `${path} ${a.do}`);
  }
  const prices = JSON.stringify(REGISTRY['/staff/supplier-prices']!.build({ role: 'operations', id: null, q: {}, me: 'm' }, { d: sourcing }).blocks);
  assert.ok(prices.includes('CAD 240.00') && prices.includes('Lowest price') && prices.includes('To confirm') && !prices.includes('Old'));
  const first = (role: Role) => acts(REGISTRY['/staff/crew-plan']!.build({ role, id: null, q: {}, me: 'm' }, { d: plan })).filter((a) => a.do === 'crew_first').length;
  assert.deepEqual([first('admin'), first('operations'), first('crew')], [1, 0, 0]);
  // somebody who may not edit gets no button that changes a price
  assert.equal(acts(REGISTRY['/staff/pricing']!.build({ role: 'sales', id: null, q: {}, me: 'm' }, { d: { ...pricing, may_edit: false } })).length, 0);
  // a form's fields are all sent: none is dropped by the allow-list of the write
  for (const a of acts(REGISTRY['/staff/pricing']!.build({ role: 'admin', id: null, q: {}, me: 'm' }, { d: pricing }))) for (const x of a.fields ?? []) assert.ok(x.name in ACTIONS[a.do]!.keys, x.name);
});
test('a page with its own address comes before one with an id in that place', () => {
  assert.equal(matchPage('/staff/owners/onboarding')?.rule.pattern, '/staff/owners/onboarding');
  assert.equal(matchPage('/staff/requests/new')?.id, null);
  assert.equal(matchPage('/staff/owners/3ef92276-3066-4970-ad4e-60199f2d52f0')?.rule.pattern, '/staff/owners/[id]');
});
test('a report table reads as lines: the name, its other words, the amounts', () => {
  assert.deepEqual(rowsOf({ head: ['Code', 'Account', 'Debit', 'Credit'], rows: [['1000', 'Stripe balance', '$5.00', '$0.00'], ['', 'Total', '$5.00', '']] }),
    [{ key: '0', title: 'Stripe balance', sub: 'Code 1000', meta: 'Debit $5.00\nCredit $0.00' }, { key: '1', title: 'Total', sub: undefined, meta: 'Debit $5.00' }]);
  assert.equal(rowsOf({ head: ['Account', 'Name', 'Debit', 'Credit'], rows: [['1000', 'Stripe balance', '', '']] })[0]!.meta, '$0.00');
  assert.equal(rowsOf({ head: ['Account', 'Name', 'Amount'], rows: [['5000', 'Refunds', '$-12.50']] })[0]!.meta, '-$12.50');
});

test('nobody sees a button their role may not press: stay, turnover and its repair form', () => {
  for (const role of ROLES) {
    const ch = { charges: [{ id: 'c1', number: 'CH-1', kind_label: 'Late check-out', reason: 'r', amount_cents: 5000, status: 'proposed', answered_at: null, answer_by: '2026-02-05T12:00:00Z', evidence: [], missing: [] }], types: [], capture_limit_cents: 0 };
    const pages = [...(role === 'crew' ? [] : ['confirmed', 'checked_out', 'requested'].map((x) => REGISTRY['/staff/requests/[id]']!.build({ role, id: 'x', q: {}, me: 'me' }, { r: stay(x, role), ch, l: [] }))),
      ...(['admin', 'operations', 'guest_support', 'crew'].includes(role) ? [REGISTRY['/staff/turnovers/[id]']!.build({ role, id: 'u', q: {}, me: 'm' }, { t: { id: 'u', status: 'started', due_at: '2026-02-01T12:00:00Z', checklist: [{ item: 'Bins', done: false }, { item: 'Smoke', done: false, charge: 'smoke' }], damage_found: false, notes: null, photos: [], min_photos: 4, role, crew: null, address: 'a', listing: 'Loft', location: 'l', number: 'BK-1', check_out: '2026-02-01', check_out_time: '11:00', booking_id: 'b' } })] : [])];
    for (const a of pages.map((p) => pressable(p, role)).flatMap(acts)) if (!SPECIAL.has(a.do) && !a.do.startsWith('upload:')) assert.ok(ACTIONS[a.do] && roleOk(ACTIONS[a.do]!, role), `${role}: ${a.do} ${a.label}`);
  }
  const support = pressable(REGISTRY['/staff/turnovers/[id]']!.build({ role: 'guest_support', id: 'u', q: {}, me: 'm' }, { t: { id: 'u', status: 'open', due_at: '2026-02-01T12:00:00Z', checklist: [], photos: [], min_photos: 4, role: 'guest_support', crew: [], address: 'a', listing: 'Loft', location: 'l', number: 'BK-1', check_out: '2026-02-01', check_out_time: '11:00', booking_id: 'b' } }), 'guest_support');
  assert.deepEqual(acts(support), []); assert.deepEqual(support.blocks.map((b) => (b.t === 'card' ? b.title : b.t)), ['Getting in']);
  // only a line that can end in a charge can be marked a problem (the database refuses the others)
  assert.ok(roleOk(ACTIONS.maint_add!, 'crew') && roleOk(ACTIONS.claim_add!, 'operations'));
});
test('a link to a page the role cannot open loses its tap and keeps its words', () => {
  const d = { blocks: [{ t: 'list', items: [{ key: '1', title: 'Wifi', go: '/staff/issues/11111111-1111-1111-1111-111111111111' }, { key: '2', title: 'Lead', go: '/staff/leads' }] }, { t: 'link', label: 'Money', go: '/staff/money' }] };
  assert.deepEqual(openable(d, 'sales'), { blocks: [{ t: 'list', items: [{ key: '1', title: 'Wifi' }, { key: '2', title: 'Lead', go: '/staff/leads' }] }] });
  assert.deepEqual(openable(d, 'admin'), d);
});

test('Agents: a person asks the agent of their role once it is on; only an Admin sees the switches', () => {
  const role = { role: 'crew', label: 'Crew', enabled: true, has_key: true, preview_only: false, note: null, tools: 14, waiting: null, academy: { sections: 2, passed: 2, trained: true }, done_7d: 3, handed_back_7d: 1, failed_7d: 0 };
  const item = { id: 'i1', number: 'AG-1001', role: 'crew', source: 'staff' as const, title: 'Who has the loft', status: 'handed_back' as const, outcome: 'Nobody.', created_at: '2026-12-24T12:00:00Z', finished_at: null, asked_by: null, calls: null };
  const kinds = (d: Doc) => acts(d).map((a) => a.p?.action);
  assert.deepEqual(kinds(agentsDoc({ admin: false, roles: [role], items: [item] })), ['ask']);
  assert.deepEqual(kinds(agentsDoc({ admin: true, roles: [{ ...role, waiting: 2, note: 'Be brief' }], items: [item] })), ['ask', 'switch', 'note', 'retry']);
  assert.deepEqual(kinds(agentsDoc({ admin: false, roles: [{ ...role, enabled: false }], items: [{ ...item, status: 'queued' }] })), ['cancel']);
  assert.deepEqual(kinds(agentsDoc({ admin: true, roles: [{ ...role, enabled: false, has_key: false }], items: [] })), ['note']);
});
test('Agents: an agent shows its name and its desks, each with its own instructions; an Admin sees what we tell customers', () => {
  const desk = { role: 'operations', label: 'Operations', name: 'Gordon', enabled: true, has_key: true, preview_only: false, note: null, tools: 20, waiting: null, academy: { sections: 2, passed: 2, trained: true }, done_7d: 3, handed_back_7d: 1, failed_7d: 0 };
  const roles = [{ ...desk, desks: [{ role: 'operations', label: 'Operations', note: null, tools: 20 }, { role: 'crew', label: 'Crew', note: 'Be brief', tools: 15 }] }];
  const line = { id: 'k1', topic: 'Stay', ask: 'Can I check out late?', answer: 'Yes, for a fee, when nobody arrives.', website: false, origin: 'staff', status: 'active', asks: true, at: '2027-01-01T12:00:00Z', taught_again: 0, missed: null, instead_of: null };
  const d = agentsDoc({ admin: true, roles, items: [], knowledge: { rows: [line], settings: [{ write: '{late_checkout}', about: 'the late check-out fee' }] } } as never), words = JSON.stringify(d);
  assert.ok(words.includes('Gordon, Operations') && words.includes('Looks after: Operations, Crew.') && words.includes('For the Crew desk'));
  assert.ok(words.includes('Can I check out late?') && words.includes('{late_checkout} the late check-out fee'));
  assert.deepEqual(acts(d).map((a) => a.p?.action), ['ask', 'switch', 'note', 'note', 'know_on', 'know_off', 'know_add']);
  assert.ok(!JSON.stringify(agentsDoc({ admin: false, roles, items: [] } as never)).includes('What we tell customers'));
});

test('payouts: one that Airwallex may hold is never recorded as paid, and only an Admin takes it off', () => {
  const y = { id: 'p1', party: { kind: 'owner', name: 'Ann' }, amount_cents: 500, status: 'pending', eligible_at: '2026-02-01T15:00:00Z', sent_at: null, error: null, hold_reason: null, manual: false, account: false, tried: false, waiting: false, stopped: false, awx_ref: null };
  const acts = (o: object, role: Role) => { const m = JSON.stringify(REGISTRY['/staff/payouts']!.build({ role, id: undefined, q: {}, me: 'me' } as never, { p: [{ ...y, ...o }] })); return [...m.matchAll(/"do":"(\w+)"/g)].map((x) => x[1]); };
  assert.deepEqual(acts({}, 'finance'), ['payout_manual', 'payout_hold']);
  assert.deepEqual(acts({ waiting: true }, 'admin'), ['payout_hold']);
  assert.deepEqual(acts({ tried: true, status: 'failed', awx_ref: 'r1' }, 'finance'), ['payout_hold']);
  assert.deepEqual(acts({ tried: true, status: 'failed', awx_ref: 'r1' }, 'admin'), ['payout_hold', 'payout_awx_release']);
  assert.deepEqual(acts({ stopped: true, status: 'sent', awx_ref: 't1' }, 'admin'), ['payout_awx_release']);
  assert.deepEqual(acts({ status: 'sent' }, 'admin'), []);
});

test('documents to sign: follow, remind and withdraw in the app; a draft and a signed one have no buttons', () => {
  const view = (state: string, any = false) => ({ id: 'd1', number: 'DOC-1', title: 'Waiver', state, by: 'Gwen', withdrawn_why: null, sent_at: state === 'draft' ? null : '2026-12-01T12:00:00Z', any_signed: any, signers: [{ id: 's1', name: 'Gina', email: 'gina@example.test', signed_at: null, ended: false, opened_at: null, can_remind: true }] });
  const build = (d: unknown) => REGISTRY['/staff/documents/[id]']!.build({ role: 'guest_support', id: 'd1', q: {}, me: 'm' }, { d });
  assert.deepEqual(acts(build(view('sent'))).map((a) => a.do).sort(), ['sign_doc_remind', 'sign_doc_withdraw']);
  for (const s of ['draft', 'signed', 'withdrawn']) assert.deepEqual(acts(build(view(s))), [], s);
  const list = REGISTRY['/staff/documents']!.build({ role: 'sales', id: null, q: {}, me: 'm' }, { d: [{ ...view('sent') }] });
  assert.match(JSON.stringify(list), /DOC-1, Gina/);
  assert.ok(!roleOk(ACTIONS['sign_doc_remind']!, 'crew'));
});

test('a conversation in the app: the answer goes out the way they wrote, a guess is a question, an email set aside has its reason', () => {
  const line = { conv: 'mail:1', at: '2026-01-01T12:00:00Z', channel: 'email', sent: false, subject: 'Dates', body: 'Is it free?' };
  const t = { c: 'mail:1', name: 'Rita', channels: ['email'], waits: true, since: line.at, with: null, person: null, card: null, email: 'rita@example.test', phone: null, lead: null, mine: false, can_link: true, can_take: true, can_done: true, guess: { key: 'customer:1', label: 'Rita Roe' }, parts: [], lines: [line], more: false,
    ways: [{ channel: 'email', id: 'inbox:mail:1', to: 'rita@example.test' }] };
  const c = { role: 'guest_support' as Role, id: null, q: {}, me: 'm' }, page = REGISTRY['/staff/inbox']!;
  const d = page.build(c, { t }), a = acts(d);
  assert.deepEqual(a.find((x) => x.label === 'Send')?.p, { action: 'email', id: 'inbox:mail:1', to: 'rita@example.test' }); assert.match(JSON.stringify(d), /"Re: Dates"/);
  assert.deepEqual(a.find((x) => x.label === 'No answer needed')?.p, { do: 'done', c: 'mail:1', at: line.at });
  assert.deepEqual(a.find((x) => x.label === 'Yes, link')?.p, { do: 'link', c: 'mail:1', to: 'customer:1' }); assert.match(JSON.stringify(d), /Is this Rita Roe\?/);
  assert.equal(acts(page.build(c, { t: { ...t, ways: [] } })).some((x) => x.label === 'Send'), false);
  assert.deepEqual(page.reads({ ...c, q: { c: 'mail:1', find: 'Roe' } }).map((r) => r.p), [{ what: 'thread', c: 'mail:1' }, { what: 'find', q: 'Roe' }]);
  assert.deepEqual(page.reads({ ...c, q: { c: 'customer:1', history: '' } })[0]!.p, { what: 'history', person: 'customer:1' });
  assert.deepEqual(REGISTRY['/staff/inbox/[id]']!.reads({ ...c, id: 'x' })[0]!.p, { what: 'thread', c: 'chat:x' });
  const leads = REGISTRY['/staff/leads']!, mail = { id: 'm1', from: 'news@example.test', name: null, subject: 'Your code', at: line.at, body: '1234', status: 'aside', why: 'code' };
  const aside = leads.build({ ...c, q: { view: 'aside' } }, { a: { rows: [mail, { ...mail, id: 'm2', why: 'pitch', body: 'Hello' }] } });
  assert.match(JSON.stringify(aside), /A sign-in code/); assert.doesNotMatch(JSON.stringify(aside), /1234/); assert.deepEqual(acts(aside).map((x) => x.p), [{ id: 'm2' }]);
  assert.equal(leads.reads({ ...c, role: 'sales', q: { view: 'aside' } })[0]!.name, 'leads');
});

test('campaigns and meetings: the count and the approval for an Admin, writing for Sales, reading for crew', () => {
  const counts = { everyone: { people: 2, lately: 1 } }, one = { id: '11111111-1111-1111-1111-111111111111', kind: 'campaign', audience: 'everyone', subject: 'Spring', heading: 'Spring', body: 'Pick your dates.', button_label: null, button_path: null, version: 3, status: 'draft', address: 'x', places: [], people: 2, lately: 1 };
  const d = { on: true, daily: 200, gap_days: 7, quiet_days: 90, block: null, counts, rows: [{ ...one, created_at: '2026-12-01T15:00:00Z', approved_at: null, by: 'Sam', approved_by: null, waiting: 0, queued: 0, skipped: 0, sent: 0 }] };
  const show = (role: Role, x: object) => REGISTRY['/staff/campaigns']!.build({ role, q: { show: one.id } } as never, { d, one, s: [{ key: 'marketing_sends', on: true, people: 3, more: 0 }], ...x } as never);
  const go = acts(show('admin', {})).find((a) => a.do === 'campaign_approve');
  assert.deepEqual(go?.p, { id: one.id, version: 3, people: 2 }); assert.match(JSON.stringify(go), /2 people would get it now\. 1 person had an email from us/);
  assert.ok(acts(show('admin', {})).some((a) => a.do === 'send_switch')); assert.ok(!acts(show('sales', { s: undefined })).some((a) => ['campaign_approve', 'send_switch'].includes(a.do)));
  assert.ok(!acts(show('admin', { d: { ...d, on: false } })).some((a) => a.do === 'campaign_approve'));
  const m = { may_add: false, invites_on: false, me: 'x', people: [], rows: [{ id: 'm', title: 'Week plan', starts_at: '2026-12-01T15:00:00Z', day: '2026-12-01', time: '10:00', minutes: 30, place: null, note: null, mine: false, by: 'Sam', people: [{ id: 'x', name: 'Cru' }] }] };
  const meet = (x: object) => acts(REGISTRY['/staff/meetings']!.build({ role: 'crew', q: {} } as never, { d: { ...m, ...x } } as never)).map((a) => a.do);
  assert.deepEqual(meet({}), []); assert.deepEqual(meet({ may_add: true }), ['meeting_save']);
});
test('a stay: kept nights are let through by an Admin only, and a recorded step is put right with a reason', () => {
  const build = (role: Role, kind: string) => { const r = stay('checked_in', role); return pressable(REGISTRY['/staff/requests/[id]']!.build({ role, id: 'x', q: {}, me: 'me' }, { r: { ...r, conflicts: [{ id: 'c', kind, label: 'BK-2', from: '2026-02-04', to: '2026-02-05' }],
    ops: { ...r.ops, buffer: null, steps: { in_at: '2026-02-01T22:30:00Z', out_at: null, stop: null } } }, ch: null, l: [] }), role); };
  const has = (d: Doc, name: string) => acts(d).filter((a) => a.do === name);
  assert.equal(has(build('admin', 'buffer'), 'buffer_override').length, 1);
  assert.equal(has(build('guest_support', 'buffer'), 'buffer_override').length, 0);
  assert.equal(has(build('admin', 'stay'), 'buffer_override').length, 0, 'a real clash has no such button');
  const fix = has(build('operations', 'stay'), 'step_fix');
  assert.deepEqual(fix.map((a) => `${a.p!.step}:${a.p!.op}`), ['check_in:set', 'check_in:undo', 'check_out:set']);
  assert.ok(fix.every((a) => a.fields!.some((x) => x.name === 'reason' && x.required)));
  assert.equal(has(build('sales', 'stay'), 'step_fix').length, 0);
});
test('an owner: own terms in the agreement form, and the files open only for who checks them', () => {
  const file = { id: 'd1', kind: 'insurance', label: 'Insurance', listing: 'Loft', status: 'waiting', reason: null, expires_on: '2027-12-31', pdf: true, at: '2027-01-02T12:00:00Z', reviewed_at: null, by: null };
  const o = { id: 'o', customer_id: 'c', name: 'Olga Test', email: 'o@example.test', created_at: '2026-01-01T12:00:00Z', fee_words: '$500 a month for each place', fee_usual: 20, listings: [], agreements: [], stays: [], notices: [], files: [file] };
  const build = (role: Role) => pressable(REGISTRY['/staff/owners/[id]']!.build({ role, id: 'o', q: {}, me: 'me' }, { o }), role);
  const words = (d: Doc) => JSON.stringify(d);
  assert.match(words(build('sales')), /"plan".*"tiers".*"monthly".*"starts"/);
  assert.match(build('sales').lead!, /\$500 a month/);
  assert.ok(acts(build('operations')).filter((a) => a.do === 'owner_document_review').length === 2 && words(build('operations')).includes('"ids":["d1"]'));
  for (const role of ['sales', 'finance', 'guest_support'] as Role[]) { const d = build(role); assert.ok(words(d).includes('Insurance, Loft') && !words(d).includes('"ids":["d1"]') && !acts(d).some((a) => a.do === 'owner_document_review'), role); }
});
