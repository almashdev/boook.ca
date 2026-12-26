import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { exampleOf, EXAMPLES } from './examples.ts';

test('every example picture is on disk, with its maker, and no file is left without one', () => {
  for (const e of EXAMPLES) assert.ok(existsSync(`public${e.src}`) && e.by && e.licence, e.src);
  assert.deepEqual(readdirSync('public/examples').map((f) => `/examples/${f}`).sort(), EXAMPLES.map((e) => e.src).sort());
});
test('a business gets a picture of its own kind, always the same one', () => {
  for (const [kind, style, want] of [['stay', 'motel', 'room'], ['stay', 'cottage', 'cottage'], ['stay', 'hostel', 'hostel'], ['boat', 'fishing_charter', 'charter'], ['boat', 'boat_rental', '(boat|marina)'], ['jet_ski', 'boat_rental', 'jetski'], ['boat', 'owner', '(boat|marina)'], ['chauffeur', 'limousine', 'limo'], ['chauffeur', 'airport_transfer', 'car']] as const)
    for (const id of ['a', 'b7', '0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f']) { assert.match(exampleOf(id, kind, style).src, new RegExp(`/${want}-\\d+\\.webp$`)); assert.equal(exampleOf(id, kind, style).src, exampleOf(id, kind, style).src); }
});
