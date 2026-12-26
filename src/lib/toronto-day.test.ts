import assert from 'node:assert/strict';
import { test } from 'node:test';
import { torontoOffset } from './toronto-day.ts';

test('Toronto is five hours behind UTC in winter and four in summer', () => {
  assert.equal(torontoOffset(new Date('2026-12-26T12:00:00Z')), -300);
  assert.equal(torontoOffset(new Date('2026-07-01T03:30:00Z')), -240);
});
