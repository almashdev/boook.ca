import assert from 'node:assert/strict';
import { test } from 'node:test';
import { didOf } from './did.ts';

test('a job says what it did, in counts, or nothing', () => {
  assert.equal(didOf(undefined), null);
  assert.equal(didOf(0), null);
  assert.equal(didOf(4), '4');
  assert.equal(didOf([]), null);
  assert.equal(didOf({ due: 5, sent: 0 }), null);
  assert.equal(didOf({ due: 5, sent: 3, review_asks: 2, name: 'x' }), 'sent 3, review asks 2');
  assert.equal(didOf({ changed: true, reached: true }), 'changed');
});
