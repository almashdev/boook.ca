import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIcal, parseIcal } from './ical.ts';

test('the export is a valid calendar with all-day busy ranges and no names', () => {
  const text = buildIcal('Test, Loft', [{ uid: 'stay-1@boook.ca', from: '2026-12-01', to: '2026-12-04', summary: 'Reserved' }], new Date('2026-11-13T10:00:00Z'));
  assert.match(text, /^BEGIN:VCALENDAR\r\n/); assert.match(text, /DTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261204/); assert.match(text, /X-WR-CALNAME:Test\\, Loft/);
  assert.deepEqual(parseIcal(text), [{ uid: 'stay-1@boook.ca', from: '2026-12-01', to: '2026-12-04', summary: 'Reserved' }]);
});
test('a listing site feed: folded lines, timed events, cancelled events, a missing end', () => {
  const feed = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:abc-1', 'DTSTART;VALUE=DATE:20261210', 'DTEND;VALUE=DATE:20261213', 'SUMMARY:Reserved', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:abc-2-with-a-very-long-identifier-that-the-site-folds-over', ' -two-lines', 'DTSTART:20261220T150000Z', 'DTEND:20261222T110000Z', 'SUMMARY:Airbnb (Not available)', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:abc-3', 'DTSTART;VALUE=DATE:20261225', 'STATUS:CANCELLED', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:abc-4', 'DTSTART;VALUE=DATE:20261228', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const e = parseIcal(feed);
  assert.equal(e.length, 3);
  assert.deepEqual(e[0], { uid: 'abc-1', from: '2026-12-10', to: '2026-12-13', summary: 'Reserved' });
  assert.equal(e[1]!.uid, 'abc-2-with-a-very-long-identifier-that-the-site-folds-over-two-lines'); assert.equal(e[1]!.to, '2026-12-22');
  assert.deepEqual([e[2]!.from, e[2]!.to], ['2026-12-28', '2026-12-29']);
});
test('a page that is not a calendar is a failure, never an empty calendar', () => {
  assert.throws(() => parseIcal('<html>Sign in</html>')); assert.throws(() => parseIcal(''));
  assert.deepEqual(parseIcal('BEGIN:VCALENDAR\r\nEND:VCALENDAR'), []);
});
