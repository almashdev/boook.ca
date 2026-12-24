import assert from 'node:assert/strict';
import test from 'node:test';
import { keepNewest } from './keep-newest.ts';

test('a full cache drops the entry written longest ago, and a rewritten one counts as new', () => {
  const m = new Map<string, number>();
  for (const [k, v] of [['a', 1], ['b', 2], ['c', 3], ['a', 4], ['d', 5]] as const) keepNewest(m, k, v, 3);
  assert.deepEqual([...m], [['c', 3], ['a', 4], ['d', 5]]);
});
