import 'server-only';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { GAME_TEXT } from '@/features/games/words';
import type { Play } from '@/features/games/types';
import { visitorKey } from './visitor';

/** One play for this visitor, for the website and the app alike. The database draws the prize before the game starts (mig 0017,
 *  app.game_draw) and keeps the limits; the game only shows it. `play` is null while the games are off. */
export async function drawGame(h: Headers, wanted: unknown): Promise<{ play: Play | null } | { error: string }> {
  const visitor = await visitorKey(h);
  if (!visitor) return { error: 'The game could not start. Reload the page and try again.' };
  const game = typeof wanted === 'string' && /^[a-z]{3,12}$/.test(wanted) ? wanted : null;
  try { return { play: await rpc<Play | null>('game_draw', { p_visitor: visitor, p_game: game }) }; }
  catch (e) { return { error: e instanceof DbRefusal ? e.message : GAME_TEXT.failed }; }
}
