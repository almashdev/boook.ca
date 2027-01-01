import { test } from 'node:test';
import assert from 'node:assert/strict';

// Pages and routes are two bundles with their own copy of each file: a second copy must use what the first one worked out (REQ-074).
test('a second copy of the place files holds nothing of its own', async () => {
  const load = async (f: string, n: number) => (await import(`./${f}.ts?copy=${n}`)) as Record<string, unknown>;
  const [a, b] = [await load('places', 1), await load('places', 2)] as Array<{ placeIndex: () => unknown }>;
  assert.notEqual(a!.placeIndex, b!.placeIndex); assert.equal(a!.placeIndex(), b!.placeIndex());
  const { retiredSlug } = await import('./retired.ts'); retiredSlug('canada');
  const held = (globalThis as { [k: symbol]: unknown })[Symbol.for('boook.retired')]; assert.ok(held);
  const again = (await load('retired', 2)).retiredSlug as (s: string) => string | null; again('canada');
  assert.equal((globalThis as { [k: symbol]: unknown })[Symbol.for('boook.retired')], held);
});
