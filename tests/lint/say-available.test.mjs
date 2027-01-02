import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// A day, a slot, a place or a lead nobody has taken is "available". "Free" is for what costs nothing (0292, owner rule REQ-150).
// The words the database writes are checked the same way in db/tests/99_zzzzzz_say_available.sql.
const ROOTS = ['src', 'apps/boook-native/src', 'emails', 'docs/guides/src', 'docs/academy/sections'];
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = ROOTS.flatMap(walk).filter((p) => /\.(tsx?|md|json|mjs)$/.test(p) && !/\.test\.|lib\/db\/types\.ts$/.test(p));
const THING = String.raw`(?:nights?|days?|dates?|times?|slots?|places?|leads?|weeks?|items?)`;
export const BAD = [
  new RegExp(String.raw`\b${THING}\b[^.?!:;"'\`<>{}()|]{0,40}\b(?:is|are|was|were|look|looks|be|become|still|not|night|day|place|nights|days) free\b(?! (?:of|page|parking|to request))`, 'i'),
  new RegExp(String.raw`(?<!\b(?:for|as|a) )\bfree (?:and taken |for the same )?(?:nights?|days?|dates?|times?|slots?|tonight|again|next from|leads?|to take|right now|these (?:nights|days)|those (?:nights|days)|until)\b`, 'i'),
  /\b(?:nights?|days?) free for\b/i, /\b(?:when|if) (?:they|it|you) (?:are|is) free\b/i, /\bnot free\b/i
];
// code around the words: a comment is for us, and a field that is called `free` says nothing to a person
const words = (line) => line.replace(/^\s*(?:\/\/|\*|\/\*|\{\/\*).*$/, '').replace(/\s\/\/ .*$/, '').replace(/\/\*.*?\*\//g, '').replace(/\.free\b|\bfree-places\b|(?<=[{,;]\s?)free\??: /g, ' ');
const bad = (line) => BAD.some((r) => r.test(words(line)));

test('the check knows the two meanings apart', () => {
  for (const x of ['These nights are free right now', 'Free tonight', 'Take the next free lead', 'Pick nights that are free', 'when they are free next', 'Free these nights', 'Not free: booked', 'See free dates', 'Every day is free.', 'The nights are free again', 'Free and taken nights', 'a lead is free again', 'every night free for the next 30 days']) assert.ok(bad(x), x);
  for (const x of ['request your dates for free', 'Posting is free, and so is every request you get.', 'Free to request. Nothing is charged now.', 'Send your dates. It is free, and nothing is charged.', 'Free parking', 'Cancelling is free.', 'Price ($, taxes in; empty: free)', 'These nights are available right now', 'the free page for your business', 'x.free ? 1 : 0']) assert.ok(!bad(x), x);
});
test('no page, screen, email or guide calls a day, a slot, a place or a lead free', () => {
  assert.ok(files.length > 500, 'the sources were not read');
  const hits = files.flatMap((p) => readFileSync(p, 'utf8').split('\n').flatMap((l, i) => (bad(l) ? [`${p}:${i + 1}: ${BAD.map((r) => r.exec(words(l))?.[0]).find(Boolean)}`] : [])));
  assert.deepEqual(hits, [], 'say "available"');
});
