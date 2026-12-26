import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameStaysAway, addSeen, appGames, cupSwaps, GAMES, handValue, nextGame, packCards, plinkoPath, plinkoSlots, settle, slotStops, slotStrip, unseen, wheelSlices, wheelStop } from './rules.ts';

// ported from the CarmaCars games rules tests (layouts and rotation only; the prize is the database's).
const prizes = [{ key: 'pct_5', short: '5%', label: '5% off' }, { key: 'pct_10', short: '10%', label: '10% off' }, { key: 'pct_15', short: '15%', label: '15% off' }];
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]!; };

test('rotation: never the same game twice in a row, a new round after every game was shown', () => {
  assert.deepEqual(unseen(['wheel'], GAMES, 'wheel').includes('wheel'), false);
  assert.deepEqual(addSeen(GAMES.slice(0, -1), 'jar'), ['jar']);
  assert.equal(nextGame({ seen: ['wheel'], last: 'wheel', on: ['wheel', 'coin'], r: () => 0 }), 'coin');
  assert.equal(nextGame({ on: [], r: () => 0 }), null);
  assert.equal(nextGame({ seen: ['coin'], last: 'coin', on: ['coin'], r: () => 0 }), 'coin');
});
test('the phone app leaves out the casino games and follows the games an Admin switched on', () => {
  assert.equal(appGames(GAMES).length, 9);
  assert.deepEqual(appGames(['wheel', 'coin', 'slots', 'blackjack']), ['coin']);
});
test('the wheel shows every prize and stops inside a slice of the drawn one', () => {
  const s = wheelSlices(prizes);
  assert.equal(s.length, 12); for (const p of prizes) assert.ok(s.some((x) => x.key === p.key));
  for (const key of ['pct_5', 'pct_10', 'pct_15']) { const stop = wheelStop(s, key, Math.random); assert.equal(s[stop.index]!.key, key); assert.ok(stop.degrees > 5 * 360 - 1); }
});
test('plinko lands in a slot of the drawn prize; the slots show the drawn prize three times', () => {
  const slots = plinkoSlots(prizes);
  for (const key of ['pct_5', 'pct_15']) { const p = plinkoPath(slots, key, Math.random); assert.equal(slots[p.slot]!.key, key); assert.equal(p.moves.filter(Boolean).length, p.slot); }
  const strip = slotStrip(prizes); for (const i of slotStops(strip, 'pct_10', Math.random)) assert.equal(strip[i]!.key, 'pct_10');
});
test('blackjack hands, the cups and the pack', () => {
  assert.equal(handValue([1, 13]), 21); assert.equal(handValue([1, 1, 9]), 21); assert.equal(handValue([10, 9, 5]), 24);
  assert.equal(settle([10, 9, 5], [10, 7], seq(5)).result, 'bust'); assert.equal(settle([1, 13], [10, 7], seq(5)).result, 'blackjack'); assert.equal(settle([10, 9], [10, 6], seq(10)).result, 'win');
  const swaps = cupSwaps(Math.random); assert.equal(swaps.length, 7); for (let i = 1; i < swaps.length; i++) assert.notDeepEqual(swaps[i], swaps[i - 1]);
  const cards = packCards(Math.random); assert.equal(cards.length, 5); assert.equal(cards[4]!.kind, 'prize');
});
test('the game stays away from a stay, an offer and a payment', () => {
  for (const p of ['/account', '/account/stays/BK-10001', '/owner/statements', '/offer/abc', '/pay/card/1', '/claim/x']) assert.equal(gameStaysAway(p), true, p);
  for (const p of ['/', '/book', '/book/a-loft', '/owners', '/claims-guide']) assert.equal(gameStaysAway(p), false, p);
});
