import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, dayClock } from './clock.ts';

test('dates and times are written in our own words, the same on server and browser', () => {
  assert.equal(calendarDay('2026-11-14'), 'Sat, Nov 14, 2026');
  assert.equal(dayClock('2026-11-14T20:05:00Z'), 'Nov 14, 2026, 3:05 p.m.');
  assert.equal(calendarDay('not a date'), '');
});
