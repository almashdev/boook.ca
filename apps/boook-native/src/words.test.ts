import test from 'node:test';
import assert from 'node:assert/strict';
import { clock, nice, niceDoc } from './words.ts';

test('calendar days in a sentence read as days; codes, links and times are left alone', () => {
  assert.equal(nice('King West. 2027-01-03 to 2027-01-06, 2 guests.'), 'King West. Jan 3, 2027 to Jan 6, 2027, 2 guests.');
  assert.equal(nice('id 24018d9c-2027-01-03-x, /staff?day=2027-01-03, 2027-13-40, 2026-11'), 'id 24018d9c-2027-01-03-x, /staff?day=2027-01-03, 2027-13-40, Nov 2026');
  assert.equal(nice('HST 13.0#%, tax 12.5#%'), 'HST 13%, tax 12.5%');
});
test('clock times', () => { assert.equal(clock('16:00'), '4:00 p.m.'); assert.equal(clock('00:30'), '12:30 a.m.'); assert.equal(clock('From 4'), 'From 4'); });
test('a staff page: words change, what a button sends does not', () => {
  const d = { path: '/staff/calendar?in=2027-01-03', title: 'Due 2027-01-03', blocks: [{ t: 'card', body: [{ t: 'list', items: [{ key: '2027-01-03', title: 'x', badges: [{ t: 'due 2027-01-03', tone: 'gold' }], acts: [{ label: 'Book', do: 'x', p: { at: '2027-01-03' }, fields: [{ name: 'd', label: 'Day', kind: 'date', value: '2027-01-03' }] }] }] }] }, { t: 'nights', days: ['2027-01-03'] }] };
  const n = niceDoc(d), it = n.blocks[0]!.body![0]!.items[0]!;
  assert.equal(n.title, 'Due Jan 3, 2027'); assert.equal(n.path, d.path); assert.equal(it.badges[0]!.t, 'due Jan 3, 2027'); assert.deepEqual(it.acts[0]!.p, { at: '2027-01-03' });
  assert.equal(it.acts[0]!.fields[0]!.value, '2027-01-03'); assert.equal(n.blocks[1]!.days![0], '2027-01-03'); assert.equal(n.blocks[0]!.t, 'card');
});

test('a time at the end of a sentence has one full stop', () => { assert.equal(nice('Signed on Dec 24, 2026, 4:15 p.m..'), 'Signed on Dec 24, 2026, 4:15 p.m.'); });
test('doubled full stops and a count of one', () => { assert.equal(nice('Keys are on the table.. The turnover'), 'Keys are on the table. The turnover'); assert.equal(nice('Wait...'), 'Wait...'); assert.equal(nice('1 guests, 11 guests, 1 nights'), '1 guest, 11 guests, 1 night'); });
