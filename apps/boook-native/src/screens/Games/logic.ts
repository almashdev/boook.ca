// The show part of the games that the kit does not have for a phone: how a flat card turns, what a finger has scratched off,
// and when a visit is over. Nothing here knows how a prize is drawn: the server does that before a game starts.

/** A flat thing that turns over `halves` times: how wide it looks, and which side faces you, along a value from 0 to 1. An even
 *  number of halves ends on the front, an odd one on the back. */
export function flip(halves: number): { input: number[]; scaleX: number[]; front: number[]; back: number[] } {
  const input = [0], scaleX = [1], front = [1];
  for (let i = 0; i < halves; i++) {
    const mid = (i + 0.5) / halves, side = i % 2 ? 0 : 1;
    input.push(mid - 0.0001, mid, (i + 1) / halves); scaleX.push(0.001, 0.001, 1); front.push(side, 1 - side, 1 - side);
  }
  return { input, scaleX, front, back: front.map((x) => 1 - x) };
}

export const COLS = 20, ROWS = 10, FINGER = 20;
/** The squares of the silver layer a finger at x, y uncovers, on a card w by h. */
export function rubbed(x: number, y: number, w: number, h: number): number[] {
  const out: number[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (Math.hypot(((c + 0.5) * w) / COLS - x, ((r + 0.5) * h) / ROWS - y) <= FINGER) out.push(r * COLS + c);
  return out;
}
/** Enough is gone to show the prize (the website's 45 percent). */
export const uncovered = (cells: number) => cells / (COLS * ROWS) > 0.45;

/** One play a visit. In the app a visit ends when the app starts again or the day changes. */
export interface Played { day: string; code: string; prize: string }
export const playedNow = (p: Played | null, today: string): Played | null => (p && p.day === today ? p : null);
