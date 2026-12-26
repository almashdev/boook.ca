import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { textProblem } from '@almash/kit/glance';
import { DAY_PARTS, GLANCE_MIN_APP, glanceView, VOCAB, type GlanceFacts, type GlanceStay } from './glance-view.ts';
import { readCard, readPhone } from './glance-body.ts';

const ID = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11';
const NOW = Date.parse('2026-06-10T14:00:00Z'); // 10:00 a.m. in Toronto
const stay = (o: Partial<GlanceStay> = {}): GlanceStay => ({ id: ID, number: 'BK-10001', status: 'confirmed', in_at: '2026-06-10T20:00:00Z', out_at: '2026-06-12T15:00:00Z', in_from: '2026-06-10T13:00:00Z', out_from: '2026-06-12T12:00:00Z', answer_by: null, pay: false, photo_id: false, ...o });
const guest = (stays: GlanceStay[], o: Partial<Extract<GlanceFacts, { kind: 'guest' }>> = {}): GlanceFacts => ({ kind: 'guest', stays, owner: null, asks: 0, ...o });
const view = (f: GlanceFacts, now = NOW) => { const r = glanceView(f, now); assert.deepEqual(r.refused, []); return r.view; };
const rows = (f: GlanceFacts, now = NOW) => view(f, now).board?.rows.map((r) => [r.title, r.note, r.time]);

test('guest, the check-in day: the card says from when, and is gone once checked in', () => {
  const v = view(guest([stay()]));
  assert.deepEqual(v.live, [{ kind: 'check_in', id: ID, icon: 'key', title: 'Check-in today', step: 'Check-in from 4:00 p.m.', short: 'Check-in', startsAt: null, endsAt: '2026-06-10T20:00:00Z', staleAt: null, path: '/account/stays/BK-10001' }]);
  assert.deepEqual([v.board?.lead.value, v.board?.lead.label], ['Today', 'Check-in 4 p.m.']);
  assert.equal(view(guest([stay()]), Date.parse('2026-06-10T12:59:00Z')).live.length, 0);             // not before its hour
  assert.equal(view(guest([stay()]), Date.parse('2026-06-10T21:00:00Z')).live[0]?.endsAt, null);       // late: no clock, still open
  assert.equal(view(guest([stay({ status: 'checked_in' })])).live.length, 0);
  assert.equal(view(guest([stay({ photo_id: true })])).live[0]?.step, 'Photo ID needed first');
});
test('guest, the check-out day: the clock counts to the time, also when nobody pressed I have arrived', () => {
  const now = Date.parse('2026-06-12T13:00:00Z');
  for (const status of ['checked_in', 'confirmed']) {
    const v = view(guest([stay({ status })]), now);
    assert.deepEqual(v.live.map((l) => [l.kind, l.step, l.endsAt]), [['check_out', 'Check-out by 11:00 a.m.', '2026-06-12T15:00:00Z']]);
    assert.deepEqual([v.board?.lead.value, v.board?.lead.label], ['Today', 'Check-out 11 a.m.']);
  }
  assert.equal(view(guest([stay({ status: 'checked_in' })]), Date.parse('2026-06-11T13:00:00Z')).live.length, 0);
});
test('guest: the short time keeps its minutes when it has some', () => {
  assert.equal(view(guest([stay({ in_at: '2026-06-10T20:30:00Z' })])).board?.lead.label, 'Check-in 4:30 p.m.');
});
test('guest: what needs them comes first; only an offer; nothing', () => {
  const offer = stay({ number: 'BK-10002', status: 'offered', in_at: '2026-07-01T20:00:00Z', answer_by: '2026-06-10T22:00:00Z' });
  assert.deepEqual(rows(guest([stay({ pay: true, photo_id: true }), offer])), [['Stay BK-10001', 'Payment open', ''], ['Offer BK-10002', 'Answer by 6:00 p.m.', ''], ['Stay BK-10001', 'Check-in 4 p.m.', 'Today']]);
  assert.deepEqual(rows(guest([stay({ photo_id: true })]))?.[0], ['Stay BK-10001', 'Photo ID needed', '']);
  assert.equal(view(guest([offer])).board?.lead.value, 'Offer ready');
  assert.deepEqual(rows(guest([stay({ status: 'needs_info' })])), [['Stay BK-10001', 'We have a question', '']]);
  assert.deepEqual(rows(guest([], { asks: 2 })), [['Requests to answer', '', '2']]);
  assert.equal(view(guest([])).board, null);
});
test('owner: the next arrival or departure at their places and what waits, and no card for it', () => {
  const owner = { to_sign: 1, bank: true, changes: 0, moves: [{ number: 'BK-10007', kind: 'in' as const, at: '2026-06-12T20:00:00Z' }] };
  const v = view(guest([], { owner }));
  assert.deepEqual([v.board?.lead.value, v.board?.lead.label, v.board?.lead.path], ['Fri, Jun 12', 'Next arrival', '/owner/stays']);
  assert.deepEqual(v.board?.rows.map((r) => r.title), ['Agreements to sign', 'Bank account needed', 'Arrival BK-10007']);
  assert.deepEqual(v.live, []);
  const quiet = { to_sign: 0, bank: false, changes: 0, moves: [] };
  assert.equal(view(guest([], { owner: quiet })).board?.lead.value, 'All clear');
  assert.equal(view(guest([stay()], { owner: quiet })).board?.title, 'Your stay');       // an owner who travels sees the stay
  assert.equal(view(guest([stay()], { owner })).live[0]?.kind, 'check_in');
});
test('crew: the next turnover, and the timer of the one in progress', () => {
  const job = { id: ID, number: 'BK-10001', status: 'open', due_at: '2026-06-10T20:00:00Z', started_at: null, mine: true };
  const v = view({ kind: 'crew', turnovers: [job, { ...job, number: 'BK-10003', due_at: '2026-06-11T20:00:00Z', mine: false }] });
  assert.deepEqual([v.board?.lead.value, v.board?.lead.label], ['4:00 p.m.', 'Next turnover']);
  assert.deepEqual(v.board?.rows.map((r) => [r.title, r.note, r.time]), [['Turnover BK-10001', 'Ready by 4:00 p.m.', 'Today'], ['Turnover BK-10003', 'Nobody has it yet', 'Tomorrow']]);
  assert.deepEqual(v.live, []);
  const run = view({ kind: 'crew', turnovers: [{ ...job, status: 'started', started_at: '2026-06-10T13:30:00Z' }] });
  assert.deepEqual(run.live.map((l) => [l.kind, l.id, l.title, l.step, l.startsAt, l.path]), [['turnover', ID, 'Turnover BK-10001', 'Ready by 4:00 p.m.', '2026-06-10T13:30:00Z', `/staff/turnovers/${ID}`]]);
  assert.equal(view({ kind: 'crew', turnovers: [] }).board, null);
});
test('staff: the counts of their day and no card; ended access: nothing', () => {
  const v = view({ kind: 'staff', parts: DAY_PARTS.map((title, i) => ({ title, url: '/staff/now', count: i + 1 })) });
  assert.deepEqual([v.board?.lead.value, v.board?.lead.label, v.board?.rows.length, v.live.length], ['1', 'Arriving today', 3, 0]);
  for (const title of DAY_PARTS) assert.ok(view({ kind: 'staff', parts: [{ title, url: '/staff/now', count: 3 }] }).board, title);
  assert.equal(view({ kind: 'staff', parts: [] }).board?.lead.value, 'All clear');
  assert.deepEqual([view({ kind: 'none' }).board, view({ kind: 'none' }).live], [null, []]);
});
test('free words and odd data never reach a Lock Screen', () => {
  const r = glanceView({ kind: 'staff', parts: [{ title: 'Arriving today', url: '/staff/now', count: 1 }, { title: 'Call Maria Example', url: '/staff/now', count: 1 }] }, NOW);
  assert.ok(!JSON.stringify(r.view).includes('Maria')); assert.equal(r.refused.length, 1);
  const a = glanceView(guest([stay({ number: '12 Example Street' })]), NOW);
  assert.ok(!JSON.stringify(a.view).includes('Example Street')); assert.ok(a.refused.length > 0);
});
test('every phrase fits; the version is the app\'s', () => {
  for (const p of Object.values(VOCAB.phrases)) assert.equal(textProblem(p.replace('{ref}', 'BK-10001').replace('{time}', '4:00 p.m.'), VOCAB, 40), null, p);
  assert.equal(JSON.parse(readFileSync('apps/boook-native/app.json', 'utf8')).expo.version, GLANCE_MIN_APP);
});
test('reads only what a phone may say', () => {
  const token = 'a'.repeat(40);
  assert.deepEqual(readPhone({ token, platform: 'ios', app: '1.1.0', start: 'ab'.repeat(20), draws: false }), { token, platform: 'ios', app: '1.1.0', start: 'ab'.repeat(20), draws: false });
  assert.deepEqual(readPhone({ token: 'short', app: 'x', start: 'zz', who: 'staff:1' }), { token: null, platform: 'ios', app: null, start: null, draws: true });
  assert.deepEqual(readCard({ token, over: 'swiped' }), { token, over: 'swiped' });
  assert.deepEqual(readCard({ token, key: `check_in:${ID}`, activity: 'x', live: null }), { token, key: `check_in:${ID}`, activity: 'x', live: null });
  assert.equal(readCard({ token, key: 'no', activity: 'x' }), null);
});

test('the place shows its public photo, small, beside a stay, a move and a turnover; anything else is refused', () => {
  const own = `/api/photos/${ID}`, small = `${own}?small=1`;
  const g = view(guest([stay({ pic: own })])).board!;
  assert.deepEqual([g.lead.pic, g.rows[0]?.pic], [small, small]);
  assert.equal(view(guest([stay({ pic: `${own}?v=ab12cd34` })])).board?.lead.pic, `${own}?v=ab12cd34&small=1`);
  assert.equal('pic' in view(guest([stay()])).board!.lead, false);
  const owner = view(guest([], { owner: { to_sign: 0, bank: false, changes: 0, moves: [{ number: 'BK-1', kind: 'in', at: '2026-06-11T20:00:00Z', pic: own }] } })).board!;
  assert.deepEqual([owner.lead.pic, owner.rows[0]?.pic], [small, small]);
  const crew = view({ kind: 'crew', turnovers: [{ id: ID, number: 'BK-1', status: 'open', due_at: '2026-06-10T20:00:00Z', started_at: null, mine: true, pic: own }] }).board!;
  assert.deepEqual([crew.lead.pic, crew.rows[0]?.pic], [small, small]);
  assert.equal(glanceView(guest([stay({ pic: 'https://elsewhere.example/x.jpg' })]), NOW).view.board?.lead.pic, undefined);
});
