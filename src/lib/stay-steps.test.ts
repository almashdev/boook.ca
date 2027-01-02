import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrivalList, stayNext, stayStep, staySteps, stepRows, type StayFacts } from './stay-steps.ts';

const base: StayFacts = { status: 'confirmed', check_in: '2027-01-03', check_out: '2027-01-06', paid: true, signed: true, balance_cents: 0, offer: true, id_required: true, id_status: 'approved', opens: 'Jan 1, 2027, 12:00 a.m.', last_day: false, details_open: false,
  can_arrive: false, can_leave: false, can_review: false, reviewed: false, in_time: '16:00', out_time: '11:00', deposit: null, answer: false, ended: false, shut: null };
const at = (o: Partial<StayFacts>) => ({ ...base, ...o });

test('each status stands on its step', () => {
  const want: Array<[Partial<StayFacts>, string | null]> = [[{ status: 'requested' }, 'request'], [{ status: 'offered' }, 'offer'], [{ status: 'accepted' }, 'pay'], [{ id_status: null }, 'id'], [{}, 'check_in'], [{ status: 'checked_in' }, 'stay'], [{ status: 'checked_in', can_leave: true }, 'stay'], [{ status: 'checked_in', can_leave: true, last_day: true }, 'check_out'], [{ status: 'completed' }, 'review'], [{ status: 'cancelled' }, null]];
  for (const [o, k] of want) assert.equal(stayStep(at(o)), k);
  assert.deepEqual(staySteps(at({ status: 'accepted' })).map((s) => s.state), ['done', 'done', 'done', 'now', 'later', 'later', 'later', 'later', 'later']);
  assert.equal(staySteps(at({ id_required: false, id_status: null })).some((s) => s.key === 'id'), false);
  assert.ok(staySteps(at({ status: 'completed', reviewed: true })).every((s) => s.state === 'done'));
});
test('one next thing, money and answers first, times as people read them', () => {
  assert.equal(stayNext(at({ status: 'offered' })).go, 'offer');
  assert.equal(stayNext(at({ balance_cents: 123456 })).title, 'One payment is left'); assert.equal(stayNext(at({ balance_cents: 123456 })).button, 'Pay $1,234.56');   // Still to pay names the amount; the button is for an older app without that list
  assert.equal(stayNext(at({ answer: true, balance_cents: 5 })).go, 'change');
  assert.match(stayNext(at({})).body, /from 4:00 p\.m\. on Jan 3, 2027\. From/);
  assert.equal(stayNext(at({ id_status: 'submitted' })).go, null);
  assert.equal(stayNext(at({ can_arrive: true })).go, 'arrive');
  assert.equal(stayNext(at({ status: 'accepted' })).button, 'Pay to confirm'); assert.equal(stayNext(at({ status: 'accepted', shut: 'These dates have passed.' })).go, 'browse');
  assert.equal(stayNext(at({ status: 'requested', ended: true })).button, 'Ask for a new offer');
});
test('the damage deposit asks for a card only when it needs one', () => {
  assert.equal(stayNext(at({ deposit: 'needed' })).go, 'deposit');
  assert.equal(stayNext(at({ deposit: 'needed', id_status: null })).go, 'id');
  assert.equal(stayNext(at({ deposit: 'needed', balance_cents: 100 })).go === 'deposit', false);
  for (const deposit of ['done', 'soon', 'later', null] as const) assert.notEqual(stayNext(at({ deposit })).go, 'deposit');
  const line = (deposit: StayFacts['deposit']) => arrivalList(at({ deposit }), { has_phone: true, has_second_contact: true }).find((i) => /deposit/i.test(i.label));
  assert.equal(line('needed')?.go, 'deposit'); assert.equal(line('done')?.done, true); assert.equal(line('later')?.go, null); assert.equal(line(null), undefined);
});
test('the arrival list is for a confirmed stay', () => {
  assert.deepEqual(arrivalList(at({ id_status: null }), { has_phone: true, has_second_contact: false }).map((i) => i.done), [true, false, true, false, false]);
  assert.equal(arrivalList(at({ status: 'checked_in' }), { has_phone: true, has_second_contact: true }).length, 0);
});

test('a recorded step can be put right, in Toronto time, and only the last one is taken back', () => {
  const now = new Date('2027-01-08T15:00:00Z'), in_at = '2027-01-03T22:30:00Z', out_at = '2027-01-06T15:15:00Z';
  const rows = (status: string, o = {}) => stepRows(status, { in_at: null, out_at: null, stop: null, ...o }, '2027-01-03', '2027-01-09', now);
  assert.deepEqual(rows('checked_in', { in_at }).map((r) => [r.step, r.day, r.time, r.undo]), [['check_in', '2027-01-03', '17:30', true], ['check_out', '2027-01-08', '', false]]);
  assert.deepEqual(rows('checked_out', { in_at, out_at }).map((r) => [r.day, r.time, r.undo]), [['2027-01-03', '17:30', false], ['2027-01-06', '10:15', true]]);
  const shut = rows('completed', { in_at, out_at, stop: 'This stay is closed.' });
  assert.deepEqual(shut.map((r) => [r.undo, r.stop]), [[false, null], [false, 'This stay is closed.']]);
  assert.equal(rows('confirmed').length, 1);
  assert.equal(stepRows('confirmed', { in_at: null, out_at: null, stop: null }, '2027-02-01', '2027-02-03', now).length, 0);
  assert.equal(rows('offered').length, 0);
});
