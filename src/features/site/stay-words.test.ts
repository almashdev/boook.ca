import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datesPassed, estimateWords } from './stay-words.ts';

// money: a guest whose dates went by was told to pay for them (Jan 1, 2027)
test('a request whose dates went by unpaid asks for nothing', () => {
  const r = { status: 'accepted', check_in: '2026-12-23' };
  assert.equal(datesPassed(r, '2027-01-01'), true);
  assert.equal(datesPassed(r, '2026-12-23'), false);
  assert.equal(datesPassed({ ...r, status: 'confirmed' }, '2027-01-01'), false);
  assert.deepEqual(estimateWords('accepted', '$642.60'), ['Total', '$642.60']);
  assert.match(estimateWords('requested', '$540.00')[1], /before taxes/);
});
