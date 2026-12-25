import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leadDetail } from './words.ts';

test('what a form kept beside a lead reads as words: a time as a date, no internal ids, no nested data', () => {
  const rows = leadDetail({ play_id: '7d41a220', id: 'x', expires_at: '2027-01-01T07:35:24.536967-05:00', prize: '$25 off', guests: 2, pets: true, more: { a: 1 }, paid: 'Paid' }, (s) => s.replace(/_/g, ' '), () => 'Jan 1, 7:35 a.m.');
  assert.deepEqual(rows, [['expires at', 'Jan 1, 7:35 a.m.'], ['prize', '$25 off'], ['guests', '2'], ['pets', 'yes'], ['paid', 'Paid']]);
  assert.deepEqual(leadDetail(null, String, String), []);
});
