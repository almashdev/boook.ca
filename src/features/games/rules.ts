// Prize games (lead capture): the rotation and the layouts the games draw. Pure functions (no browser, no imports) so
// they are unit tested and shared by the pop-up and the games. The prize itself is drawn by the database
// (app.game_draw); nothing here can change it. Ported from the CarmaCars games rules, layouts only.

export { type PrizeWord, wheelSlices, wheelStop, plinkoSlots, plinkoPath, handValue, settle, cupSwaps, packCards, slotStrip, slotStops } from '@almash/kit/games/play';
// the games' show helpers live in the kit (REQ-078); this file keeps the brand's triggers and memory
export type GameKind = 'wheel' | 'scratch' | 'blackjack' | 'cups' | 'plinko' | 'pack' | 'coin' | 'dice' | 'slots' | 'drop' | 'mystery' | 'jar';
/** The games, in the database's order (setting game_kinds lists the ones that are on). */
export const GAMES: GameKind[] = ['wheel', 'scratch', 'blackjack', 'cups', 'plinko', 'pack', 'coin', 'dice', 'slots', 'drop', 'mystery', 'jar'];

/** Where the game never opens: a person who reads their stay, signs, pays or fills in a claim is not interrupted. */
export const gameStaysAway = (path: string): boolean => /^\/(account|owner|offer|pay|my-request|call|claim|link-expired|unsubscribe)(\/|$)/.test(path);

/** The games this browser has shown in the current round, with one more: once every game on was shown, a new round
 *  starts with the one just shown (so the next is never the same twice in a row). */
/** The games the phone app shows. Blackjack, slots and the wheel stay on the website: Google Play takes no casino-style game
 *  that gives prizes, and Apple rates an app with one 18+. */
export const appGames = (on: readonly string[]): GameKind[] => GAMES.filter((g) => on.includes(g) && g !== 'blackjack' && g !== 'slots' && g !== 'wheel');
export function addSeen(seen: GameKind[] | undefined, g: GameKind, on: GameKind[] = GAMES): GameKind[] {
  const s = (seen ?? []).filter((x) => on.includes(x));
  const next = s.includes(g) ? s : [...s, g];
  return on.every((x) => next.includes(x)) ? [g] : next;
}

/** The games that may come next: the ones still to come in this round
 *  (all of them again once the round is complete), never the game shown last while another is on, so one
 *  visitor never gets the same game twice in a row. */
export function unseen(seen: GameKind[] | undefined, on: GameKind[] = GAMES, last?: GameKind): GameKind[] {
  const s = (seen ?? []).filter((x) => on.includes(x));
  let left = on.filter((x) => !s.includes(x));
  if (!left.length) left = on;
  const fresh = left.filter((x) => x !== last);
  return fresh.length ? fresh : left;
}
/** One pick by weight among the games that may come next. */
export function nextGame(a: { seen?: GameKind[]; last?: GameKind; on?: GameKind[]; weights?: Partial<Record<GameKind, number>>; r: () => number }): GameKind | null {
  const on = (a.on ?? GAMES).filter((g) => (a.weights ? (a.weights[g] ?? 0) > 0 : true));
  if (!on.length) return null;
  const pool = unseen(a.seen, on, a.last);
  const w = pool.map((g) => (a.weights ? a.weights[g] ?? 0 : 1));
  const total = w.reduce((x, y) => x + y, 0);
  let x = a.r() * total;
  for (let i = 0; i < pool.length; i++) { x -= w[i]!; if (x < 0) return pool[i]!; }
  return pool[pool.length - 1]!;
}

