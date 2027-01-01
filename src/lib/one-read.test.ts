import { test } from 'node:test';
import assert from 'node:assert/strict';
import { oneRead } from './one-read.ts';

test('fifty visitors at once make one read, and the next one reads again', async () => {
  const running = new Map<string, Promise<unknown>>();
  let runs = 0;
  const load = async () => { await new Promise((r) => setTimeout(r, 5)); return ++runs; };
  assert.deepEqual(new Set(await Promise.all(Array.from({ length: 50 }, () => oneRead(running, 'a', load)))), new Set([1]));
  assert.equal(await oneRead(running, 'a', load), 2);
});
test('a failed read fails for who waited and leaves nothing behind', async () => {
  const running = new Map<string, Promise<unknown>>();
  const bad = () => oneRead(running, 'a', async () => { throw new Error('down'); });
  assert.deepEqual((await Promise.allSettled([bad(), bad()])).map((r) => r.status), ['rejected', 'rejected']);
  assert.equal(running.size, 0);
});
