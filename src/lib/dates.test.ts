import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clock12, day, dayRange } from './dates.ts';

test('a date, a range and a time read like people write them', () => {
  assert.equal(day('2027-01-03'), 'Jan 3, 2027');
  assert.equal(dayRange('2027-01-03', '2027-01-06'), 'Jan 3 to 6, 2027');
  assert.equal(dayRange('2027-01-30', '2027-02-02'), 'Jan 30 to Feb 2, 2027');
  assert.equal(dayRange('2026-12-30', '2027-01-02'), 'Dec 30, 2026 to Jan 2, 2027');
  assert.deepEqual(['16:00', '11:00', '00:05', '12:30'].map(clock12), ['4:00 p.m.', '11:00 a.m.', '12:05 a.m.', '12:30 p.m.']);
  assert.deepEqual([day(null), day('soon'), clock12('25:00'), dayRange(undefined, '2027-01-02')], ['', '', '', 'Jan 2, 2027']);
});
