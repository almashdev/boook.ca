import test from 'node:test';
import assert from 'node:assert/strict';
import { csvCell, csvFile } from './csv.ts';

test('a cell a spreadsheet would run is opened with an apostrophe', () => {
  for (const v of ['=HYPERLINK("http://x")', '+1 555 0100', '@SUM(A1)', '-2+3+cmd|x', '  =1+1', '\t=1', '\r=1']) assert.match(csvCell(v).replace(/^"/, ''), /^'/, v);
});
test('numbers stay numbers, commas, quotes and lines are quoted, nothing becomes the word null', () => {
  assert.equal(csvCell('-12.50'), '-12.50'); assert.equal(csvCell(-3), '-3'); assert.equal(csvCell(null), ''); assert.equal(csvCell(undefined), '');
  assert.equal(csvCell('a, b'), '"a, b"'); assert.equal(csvCell('say "hi"'), '"say ""hi"""'); assert.equal(csvCell('a\nb'), '"a\nb"');
  assert.equal(csvFile([['A', 'B'], [1, 'x']]), '\uFEFFA,B\r\n1,x\r\n');
});
