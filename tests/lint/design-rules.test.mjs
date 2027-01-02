import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// The owner's design rules, held by a test (docs/almash-port/design-rules-reels.md, Enforcement). BOOOK styles with
// Tailwind 4 (hover variants already sit inside @media (hover: hover)) and the shared tokens in globals.css.
const css = readFileSync(new URL('../../src/app/globals.css', import.meta.url), 'utf8');
const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(f) ? [p] : []; });
const tsx = walk(new URL('../../src', import.meta.url).pathname).map((p) => ({ p, text: readFileSync(p, 'utf8') }));

test('full-height sections use dvh; vh stands only right before it, for browsers that do not know dvh', () => {
  assert.deepEqual(tsx.filter((f) => /\b100vh\b|\bmin-h-screen\b|\bh-screen\b/.test(f.text)).map((f) => f.p), []);
  assert.doesNotMatch(css.replace(/((?:min-)?height): 100vh; \1: 100dvh;/g, ''), /\b100vh\b/);
});
test('inputs are at least 16px so phones do not zoom; taps have no grey flash or delay', () => {
  assert.match(css, /input, select, textarea \{ font-size: max\(16px, 1rem\); \}/);
  assert.match(css, /-webkit-tap-highlight-color: transparent; touch-action: manipulation;/);
  assert.match(css, /overscroll-behavior: contain/);
});
test('animations respect reduced motion; no linear UI transitions', () => {
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.deepEqual(tsx.filter((f) => /transition-[a-z]+[^"']*\bease-linear\b/.test(f.text)).map((f) => f.p), []);
});
test('fields carry the mobile attributes', () => {
  const bad = [];
  for (const f of tsx) for (const m of f.text.matchAll(/<input\b[^>]*>/g)) {
    const t = m[0];
    if (/name="email"/.test(t) && !/type="email"/.test(t) && !/type="hidden"/.test(t)) bad.push(`${f.p}: an email field without type="email"`);
    if (/type="number"/.test(t) && !/inputMode=/.test(t)) bad.push(`${f.p}: a number field without inputMode`);
  }
  // an iPhone's number keys have no minus
  for (const f of tsx) for (const m of f.text.matchAll(/\(minus [^<]*(<input\b[^>]*>)/g)) if (!/inputMode="text"/.test(m[1])) bad.push(`${f.p}: a field that takes a minus needs inputMode="text"`);
  assert.deepEqual(bad, []);
});
