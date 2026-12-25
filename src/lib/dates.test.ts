import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clock12, day, dayRange } from './dates.ts';
import { datesInWords, monthName } from './clock.ts';

test('a calendar date reads as words', () => {
  assert.equal(day('2027-01-03'), 'Jan 3, 2027');
  assert.equal(day('2027-01-03T23:30:00Z'), 'Jan 3, 2027');
  assert.equal(day(null), ''); assert.equal(day('soon'), ''); assert.equal(day('2027-13-03'), '');
});
test('a range says the month and the year once', () => {
  assert.equal(dayRange('2027-01-03', '2027-01-06'), 'Jan 3 to 6, 2027');
  assert.equal(dayRange('2027-01-30', '2027-02-02'), 'Jan 30 to Feb 2, 2027');
  assert.equal(dayRange('2026-12-30', '2027-01-02'), 'Dec 30, 2026 to Jan 2, 2027');
  assert.equal(dayRange('2027-01-03', '2027-01-03'), 'Jan 3, 2027');
  assert.equal(dayRange('2027-01-03', null), 'Jan 3, 2027');
});
test('a clock time reads in 12 hours', () => {
  assert.equal(clock12('16:00'), '4:00 p.m.'); assert.equal(clock12('11:30:00'), '11:30 a.m.');
  assert.equal(clock12('00:05'), '12:05 a.m.'); assert.equal(clock12('12:00'), '12:00 p.m.');
  assert.equal(clock12('after lunch'), 'after lunch'); assert.equal(clock12(null), '');
});
test('dates inside a sentence the database wrote are put in words', () => {
  assert.equal(datesInWords('Loft, 2027-03-14 to 2027-03-16, 1 guests'), 'Loft, Mar 14 to 16, 2027, 1 guest');
  assert.equal(datesInWords('Due 2027-03-14.'), 'Due Mar 14, 2027.');
  assert.equal(datesInWords('BK-10002-03-14x and 11 guests'), 'BK-10002-03-14x and 11 guests');
  assert.equal(datesInWords('Refund of $-257.00 recorded'), 'Refund of -$257.00 recorded');
  assert.equal(monthName('2027-03-01'), 'March 2027');
});
