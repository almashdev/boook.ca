import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../../../../../src/features/games/rules.ts';
import { claimMissing, GAME_WORDS, gameConditions } from '../../../../../src/features/games/words.ts';
import { COLS, flip, playedNow, ROWS, rubbed, uncovered } from './logic.ts';

test('a card or coin ends on the right side, and is thin when it changes side', () => {
  for (const [halves, front] of [[1, 0], [7, 0], [8, 1]] as const) {
    const f = flip(halves);
    assert.equal(f.front.at(-1), front); assert.equal(f.back.at(-1), 1 - front); assert.equal(f.scaleX.at(-1), 1); assert.equal(f.input.at(-1), 1);
    for (let i = 1; i < f.input.length; i++) { assert.ok(f.input[i]! > f.input[i - 1]!); if (f.front[i] !== f.front[i - 1]) assert.ok(f.scaleX[i]! < 0.01); }
  }
});
test('scratching: a finger clears what is under it, and most of the card must go', () => {
  assert.ok(rubbed(150, 75, 300, 150).length > 3); assert.equal(rubbed(-90, -90, 300, 150).length, 0);
  const all = new Set<number>(); for (let x = 0; x <= 300; x += 10) for (let y = 0; y <= 150; y += 10) rubbed(x, y, 300, 150).forEach((c) => all.add(c));
  assert.equal(all.size, COLS * ROWS); assert.ok(uncovered(91)); assert.ok(!uncovered(90));
});
test('one play a visit: a new day is a new visit', () => {
  const p = { day: '2027-03-01', code: 'BOOOK-ABC123', prize: '10% off' };
  assert.equal(playedNow(p, '2027-03-01'), p); assert.equal(playedNow(p, '2027-03-02'), null); assert.equal(playedNow(null, '2027-03-01'), null);
});
test('every game has its words, and the conditions say who runs it and that Apple does not', () => {
  for (const g of GAMES) assert.ok(GAME_WORDS[g].title && GAME_WORDS[g].pitch, g);
  const all = gameConditions(7).join(' ');
  assert.match(all, /chances of each prize differ/); assert.match(all, /ends 7 days/); assert.match(all, /BOOOK runs this game\. Apple and Google are not sponsors/); assert.match(gameConditions(1).join(' '), /ends 1 day after/);
  assert.equal(claimMissing({ name: 'Wren', email: 'wren@example.test' }), null); assert.ok(claimMissing({ name: '', email: 'wren@example.test' })); assert.ok(claimMissing({ name: 'Wren', email: 'wren' }));
});
