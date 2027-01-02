import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callDays, callView, callWhen, type CallPage } from './call-times.ts';

const page: CallPage = { name: 'Olga', booked_at: null, over: false, cancelled: false, minutes: 20, phone: '0142', open: true, seq: null, about: 'owner', slots: ['2027-01-04T15:00:00+00:00', '2027-01-04T15:20:00+00:00', '2027-01-06T04:40:00+00:00'] };
test('the open times stand under their Toronto day', () => {
  assert.deepEqual(callDays(page.slots), [{ day: '2027-01-04', label: 'Mon, Jan 4', times: [{ at: page.slots[0], label: '10:00 a.m.' }, { at: page.slots[1], label: '10:20 a.m.' }] },
    { day: '2027-01-05', label: 'Tue, Jan 5', times: [{ at: page.slots[2], label: '11:40 p.m.' }] }]);
  assert.equal(callWhen('2027-07-05T14:30:00Z'), 'Mon, Jul 5, 2027 at 10:30 a.m.');
});
test('the page says where the call stands', () => {
  assert.equal(callView(page).title, 'Pick a time for your call'); assert.equal(callView(page).ask_phone, false); assert.equal(callView({ ...page, phone: null }).ask_phone, true);
  const b = callView({ ...page, booked_at: page.slots[0]! });
  assert.ok(b.booked); assert.match(b.line, /Mon, Jan 4, 2027 at 10:00 a\.m\., Toronto time, at the number that ends in 0142\. It takes/);
  assert.equal(callView({ ...page, booked_at: page.slots[0]!, over: true }).booked, false); assert.match(callView({ ...page, cancelled: true }).title, /cancelled/);
  assert.match(callView({ ...page, open: false, slots: [] }).title, /cannot be booked/); assert.match(callView({ ...page, slots: [] }).note ?? '', /No other time/);
  assert.match(callView({ ...page, about: 'partner' }).line, /partner programme/);
});
