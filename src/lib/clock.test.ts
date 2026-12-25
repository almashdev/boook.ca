import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, dayClock, untilCheckIn } from './clock.ts';

test('dates and times are written in our own words, the same on server and browser', () => {
  assert.equal(calendarDay('2026-11-14'), 'Sat, Nov 14, 2026');
  assert.equal(dayClock('2026-11-14T20:05:00Z'), 'Nov 14, 2026, 3:05 p.m.');
  assert.equal(calendarDay('not a date'), '');
});
test('how far off check-in is reads as a sentence', () => {
  assert.deepEqual([3, 1, 0, -1].map(untilCheckIn), ['Check-in is 3 days away', 'Check-in is tomorrow', 'Check-in day is here', 'Check-in day is here']);
});
