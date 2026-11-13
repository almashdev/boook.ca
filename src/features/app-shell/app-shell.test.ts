import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNLOCK_AFTER_MS, lockDue } from './unlock.ts';

// The store app: when Face ID or the fingerprint is asked again.
test('app lock: asked again after 5 minutes away, not before', () => {
  const t = 1_000_000_000;
  assert.equal(lockDue(t, t + UNLOCK_AFTER_MS - 1), false);
  assert.equal(lockDue(t, t + UNLOCK_AFTER_MS), true);
  assert.equal(lockDue(null, t), false);
});
