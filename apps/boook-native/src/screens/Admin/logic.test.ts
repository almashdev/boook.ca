import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adjustOk, auditLine, dollars, feedUrlOk, filterListings, healCounts, healSections, healthFacts, kpiShow, kpiTarget, listingBody, listingForm, listingLead, matches, optionsOk, passPctOk, rowsOf, payTermLine, scenesText, settingPart, settingStart, settingTick, slideLines, taxBody, taxCodeOk, termsOk, weekBefore, when, words, crawlerVerdict } from './logic.ts';
import { ADMIN_LINKS } from './pages.ts';
import { groupsFor } from '../../../../../src/features/portal/nav.ts';
import { findPages, menuGroups, youPages } from '../Staff/menu.ts';
import { menuFor, TABS } from '../../../../../src/server/mobile/staff/access.ts';
import { createAdminApi } from '../../api-admin.ts';

test('dates are Toronto time in the site\'s words', () => {
  assert.equal(when('2026-11-08T20:05:00Z'), 'Nov 8, 2026, 3:05 p.m.');
  assert.equal(when('2026-07-01T04:00:00Z'), 'Jul 1, 2026, 12:00 a.m.');
  assert.equal(when(null), '');
  assert.equal(words('payout_approve'), 'payout approve');
});
test('money reads like the site: whole dollars lose cents unless exact', () => {
  assert.equal(dollars(12000), '$120'); assert.equal(dollars(12050), '$120.50'); assert.equal(dollars(12000, true), '$120.00');
});
test('listings filter by search and state, and the lead counts real and sample', () => {
  const rows = [
    { title: 'Loft', category: 'property', city: 'Toronto', status: 'live', is_sample: false },
    { title: 'Boat', category: 'boat', city: null, status: 'draft', is_sample: true },
    { title: 'Villa', category: 'property', city: 'Oakville', status: 'hidden', is_sample: false }];
  assert.equal(filterListings(rows, '', 'all').length, 3);
  assert.deepEqual(filterListings(rows, '', 'live').map((r) => r.title), ['Loft']);
  assert.deepEqual(filterListings(rows, '', 'sample').map((r) => r.title), ['Boat']);
  assert.deepEqual(filterListings(rows, 'oak', 'real').map((r) => r.title), ['Villa']);
  assert.match(listingLead(rows), /^2 real, 1 sample\./);
  assert.ok(matches('', 'x') && matches('LO', 'Loft') && !matches('zz', 'Loft', null));
});
test('the listing form fills as the site does and posts the same fields', () => {
  const f = listingForm({ id: 'a', title: 'Loft', price_cents: 12050, monthly_price_cents: 0, weekend_price_cents: 0, deposit_cents: null, images: ['https://a/1.jpg', 'https://a/2.jpg'], amenities: ['Wifi', 'Gym'], available: true, instant_book: false });
  assert.equal(f.price, '120.5'); assert.equal(f.monthly_price, ''); assert.equal(f.weekend_price, '0'); assert.equal(f.deposit, '');
  assert.equal(f.images, 'https://a/1.jpg\nhttps://a/2.jpg'); assert.equal(f.amenities, 'Wifi, Gym'); assert.equal(f.available, true); assert.equal(f.featured, false);
  const n = listingForm(null);
  assert.equal(n.available, true); assert.equal(n.status, 'draft'); assert.equal(n.category, 'property');
  assert.equal(listingBody('new', n).id, ''); assert.equal(listingBody('abc', n).id, 'abc');
});
test('feed addresses must be https', () => { assert.ok(feedUrlOk('https://x.test/a.ics')); assert.ok(!feedUrlOk('http://x.test/a.ics')); assert.ok(!feedUrlOk('')); });
test('a setting must be JSON, with the site\'s own message', () => {
  const cs = [{ name: 'v.0.a', label: 'A', kind: 'text' as const, value: 'x', group: 'Step 1', row: 0 }, { name: 'v.0.b', label: 'B', kind: 'switch' as const, value: true, group: 'Step 1', row: 0 }, { name: 'v.1.a', label: 'A', kind: 'text' as const, value: '', group: 'Add a step', row: 1 }, { name: 'v.2.a', label: 'A', kind: 'text' as const, value: '', group: 'Add a step', row: 2 }];
  assert.deepEqual(settingStart(cs), { 'v.0.a': 'x', 'v.0.b': true, 'v.1.a': '', 'v.2.a': '' });
  assert.deepEqual(cs.map((_, i) => settingPart(cs, i)), ['Step 1', null, 'Add a step', 'Add a step']);
  assert.deepEqual(settingTick(['a'], 'b'), ['a', 'b']); assert.deepEqual(settingTick(['a', 'b'], 'a'), ['b']);
});
test('audit lines and health facts use the site\'s words', () => {
  assert.deepEqual(auditLine({ action: 'setting_set', subject: 'setting', target: '1234567890', via: 'portal', actor: 'Gina', at: '2026-11-08T20:05:00Z' }), { title: 'Gina: Setting changed', detail: 'setting, 12345678, portal, Nov 8, 2026, 3:05 p.m.' });
  assert.equal(auditLine({ action: 'staff_do', subject: 'review_add', target: null, via: 'portal', actor: 'Ada', at: '2026-11-08T20:05:00Z' }).title, 'Ada: Review added');
  const facts = healthFacts({ schema: 57, outbox: { queued: 2, stale: 1, failed_today: 0, sent_today: 9 }, cache: { rows: 5, hits: 7 }, gazetteer: 0, line_set: true, local_admin: { enabled: false, last_used_at: null } }, { memory: 1, database: 2, built: 3, lastGood: 4 });
  assert.equal(facts[0]![1], '0057'); assert.equal(facts[1]![2], false); assert.equal(facts[2]![1], '9 sent, 0 failed'); assert.equal(facts[5]![2], false); assert.match(facts[6]![1], /Not set up/);
});
test('KPIs: no cases, targets, and the week before', () => {
  assert.equal(kpiShow(null, 'pct'), 'No cases yet'); assert.equal(kpiShow(80, 'pct'), '80%'); assert.equal(kpiShow(3, 'nights'), '3 nights'); assert.equal(kpiShow(5, 'min'), '5 min');
  assert.equal(kpiTarget({ key: 'a', label: 'a', value: 1, target: null, unit: 'count', met: null }), 'For the record');
  assert.equal(weekBefore('2026-11-30'), '2026-11-23');
});
test('pay terms line and tax forms', () => {
  assert.equal(payTermLine({ name: 'Gina', role: 'sales', salary_cents: 500000, hourly_cents: null, commission_bps: 250, note: null }), 'Gina, sales: $5,000.00 a month, 2.5% commission');
  assert.equal(payTermLine({ name: 'Al', role: 'guest_support', salary_cents: null, hourly_cents: null, commission_bps: null, note: 'new' }), 'Al, guest support: no pay terms yet (new)');
  assert.ok(taxCodeOk('mat') && !taxCodeOk('M') && !taxCodeOk('1a') && !taxCodeOk('a'.repeat(31)));
  assert.deepEqual(taxBody({ label: 'MAT', rate: '4', base: 'nights', max_nights: '', active: true }, '', 'c1', 'mat'), { id: '', city_id: 'c1', code: 'mat', label: 'MAT', rate: '4', base: 'nights', max_nights: '', active: true });
});
test('terms, points and academy forms check what the database checks', () => {
  assert.ok(termsOk({ title: 'Terms changed', summary: 'We changed the cancellation rules.', url: '/terms' }));
  assert.ok(!termsOk({ title: 'Hi', summary: 'We changed the cancellation rules.', url: '/terms' })); assert.ok(!termsOk({ title: 'Terms changed', summary: 'Short', url: '/terms' })); assert.ok(!termsOk({ title: 'Terms changed', summary: 'We changed the cancellation rules.', url: 'https://x' }));
  assert.ok(adjustOk({ email: 'g@x.test', points: '-20', reason: 'Goodwill' })); assert.ok(!adjustOk({ email: 'g@x.test', points: '0', reason: 'Goodwill' })); assert.ok(!adjustOk({ email: 'g@x.test', points: '1.5', reason: 'Goodwill' })); assert.ok(!adjustOk({ email: 'g@x.test', points: '5', reason: 'no' }));
  assert.ok(passPctOk('80') && !passPctOk('49') && !passPctOk('abc'));
  assert.ok(optionsOk('a\nb', '2') && !optionsOk('a', '1') && !optionsOk('a\nb', '3'));
  assert.equal(scenesText([{ caption: 'Open the page', points: ['Tap Start'], say: 'Hello' }, { caption: 'Done' }]), 'Open the page\n- Tap Start\nSay: Hello\n\nDone');
});
test('deck slides give their lines and figures name their source', () => {
  assert.deepEqual(slideLines({ kind: 'figures', figures: [{ label: 'Cities', value: '3', source: 'db' }] }), ['Cities: 3', 'Source: db']);
  assert.deepEqual(slideLines({ kind: 'points', points: ['a', 'b'] }), ['a', 'b']); assert.deepEqual(slideLines({ kind: 'updates' }), []);
});
test('self-healing sections, counts and crawler verdicts', () => {
  const s = healSections([{ status: 'escalated' }, { status: 'open' }, { status: 'healing' }, { status: 'healed' }]);
  assert.deepEqual([s.needs.length, s.fixing.length, s.fixed.length], [1, 2, 1]);
  assert.equal(healCounts({ open: 2, escalated: 1, healed_7d: 5, healed_by_playbook_7d: 3, attempts_7d: 9 }), '1 need you, 2 being fixed, 5 fixed this week (3 by a fix), 9 fixes run this week.');
  assert.equal(crawlerVerdict([]), 'No crawler visit reached the server in the last 24 hours.');
  assert.equal(crawlerVerdict([{ hits: 10, e5xx: 0, slow: 0 }]), '10 crawler visits in the last 24 hours, no server error, none slow.');
  assert.equal(crawlerVerdict([{ hits: 10, e5xx: 1, slow: 2 }]), '10 crawler visits in the last 24 hours: 1 server error, 2 slow answers (5 seconds or more).');
});
test('every site admin page is in the menu, and the API client uses the contract paths', async () => {
  const groups = menuGroups({ more: menuFor('admin'), tabs: TABS.admin, admin: true });
  const paths = groups.flatMap((g) => [...g.entries, ...(g.reports?.entries ?? [])]).map((e) => e.path);
  for (const [path, k] of Object.entries(ADMIN_LINKS)) assert.ok(k === 'listing' || path === '/admin' || paths.includes(path), `${path} is not in the menu`);
  const seen: string[] = [];
  const api = createAdminApi({ get: async (p) => { seen.push(`GET ${p}`); return { ok: true, data: {} as never }; }, post: async (p, b) => { seen.push(`POST ${p} ${JSON.stringify(b)}`); return { ok: true, data: {} as never }; } });
  await api.kpis('2026-11-23'); await api.kpis(''); await api.listing('new'); await api.payoutApprove('p1'); await api.archiveDocument('i1', true);
  assert.deepEqual(seen, ['GET /admin/kpis?week=2026-11-23', 'GET /admin/kpis', 'GET /admin/listings/new', 'POST /admin/payouts/approve {"id":"p1"}', 'POST /admin/investors/archive {"item":"i1","archived":"true"}']);
});
test('the staff menu: at most seven groups of at most seven for every role, every page there once, and a find box', () => {
  for (const role of ['admin', 'sales', 'guest_support', 'operations', 'finance', 'crew'] as const) {
    const of = { more: menuFor(role), tabs: TABS[role], admin: role === 'admin' }, groups = menuGroups(of), you = youPages(of);
    assert.ok(groups.length <= 7, `${role}: ${groups.length} groups`);
    for (const g of groups) assert.ok(g.entries.length + (g.reports ? 1 : 0) <= 7, `${role}: ${g.title} has ${g.entries.length}`);
    assert.ok(you.length <= 7, role);
    const got = [...groups.flatMap((g) => [...g.entries, ...(g.reports?.entries ?? [])]), ...you].map((e) => e.path), bar = TABS[role].map((t) => t.path);
    assert.equal(new Set(got).size, got.length);
    for (const e of menuFor(role)) assert.ok(got.includes(e.path) || bar.includes(e.path) || e.path === '/staff/search' /* the search button above the groups */, `${role}: ${e.path} is nowhere`);
    // the same groups and the same pages in each as the site's menu, less the ones on the bar
    assert.deepEqual(groups.map((g) => [g.title, [...g.entries, ...(g.reports?.entries ?? [])].map((e) => e.path).sort()]),
      groupsFor(role).map((g) => [g.label, g.links.flatMap((x) => [x, ...(x.more ?? [])]).map((x) => x.href).filter((h) => !bar.includes(h)).sort()] as const).filter((g) => g[1].length));
    assert.ok(role === 'admin' || !got.some((p) => p.startsWith('/admin')));
  }
  const admin = menuGroups({ more: menuFor('admin'), tabs: TABS.admin, admin: true });
  assert.deepEqual(findPages(admin, 'tax').map((e) => e.path), ['/admin/taxes']);
  assert.ok(findPages(admin, 'site health').some((e) => e.path === '/admin/health'));
  assert.deepEqual(findPages(admin, '  '), []);
});
test('a heading keeps its own row on a tablet and every block its place on a phone', () => {
  const b = ['a', 'b', 'c', 'h-x', 'd', 'e'].map((key) => ({ key })), keys = (n: number) => rowsOf(b, n).map((r) => r.map((x) => x.key).join('+'));
  assert.deepEqual(keys(2), ['a+b', 'c', 'h-x', 'd+e']); assert.equal(keys(1).length, 6);
});
