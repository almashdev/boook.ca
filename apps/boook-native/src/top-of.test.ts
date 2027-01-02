import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { topOf } from './top-of.ts';

test('the top of a page: past the large title on an iPhone, zero elsewhere', () => {
  assert.equal(topOf(-155, 59, true), -155);
  assert.equal(topOf(420, 59, true), -103);
  assert.equal(topOf(null, 59, true), -103);
  assert.equal(topOf(-155, 59, false), 0);
});
test('both page scrollers go to the top when the open tab is pressed', () => {
  const ui = readFileSync(new URL('./ui.tsx', import.meta.url).pathname, 'utf8');
  assert.equal(ui.match(/<ToTop first=/g)?.length, 2);
  // without this an iPhone stops at zero, with the first lines behind its bar
  assert.equal(ui.match(/scrollToOverflowEnabled/g)?.length, 2);
});
