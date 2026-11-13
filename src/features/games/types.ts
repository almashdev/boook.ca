import type { GameKind, PrizeWord } from './rules';

/** What the database drew (app.game_draw). The game on the screen is for show: it always lands on this prize. */
export interface Play { play_id: string; game: GameKind; games: GameKind[]; expires_at: string; prize: PrizeWord & { rare?: boolean }; prizes: PrizeWord[] }
export interface GameProps { prize: Play['prize']; prizes: PrizeWord[]; reduced: boolean; onReveal: () => void }
