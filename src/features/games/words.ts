import type { GameKind } from './rules.ts';

// The words of the prize games, one copy for the website's card (features/site/PrizeGame.tsx) and the phone app's screen
// (apps/boook-native, Flows/FlowsGame.tsx).
export const GAME_WORDS: Record<GameKind, { title: string; pitch: string }> = {
  wheel: { title: 'Spin to win', pitch: 'Every spin wins a saving on your first stay.' },
  scratch: { title: 'Scratch to win', pitch: 'Scratch the card. Every card wins a saving.' },
  blackjack: { title: 'Beat the dealer', pitch: 'One quick hand of blackjack. Win or lose, you get a saving.' },
  cups: { title: 'Find the ball', pitch: 'Watch the cups, then pick one. Every cup hides a saving.' },
  plinko: { title: 'Drop to win', pitch: 'Drop the disc. Every slot is a saving.' },
  pack: { title: 'Rip the pack', pitch: 'Tear open the BOOOK pack. The last card is your saving.' },
  coin: { title: 'Flip to win', pitch: 'Call heads or tails. Every flip wins a saving.' },
  dice: { title: 'Roll to win', pitch: 'Roll the dice. Every roll wins a saving.' },
  slots: { title: 'Pull to win', pitch: 'Pull the lever. Every pull lines up a saving.' },
  drop: { title: 'Prize drop', pitch: 'Turn the handle. Every capsule holds a saving.' },
  mystery: { title: 'Pick a box', pitch: 'Three boxes. Every box holds a saving.' },
  jar: { title: 'Guess the cookies', pitch: 'Guess how many cookies are in the jar. Every guess wins a saving.' }
};
/** What the games draw with: the mark on the coin and the cards, the pack's pictures, and what a prize is. */
export const GAME_LOOK = { mark: 'B', pack: { sub: 'Discount pack', art: ['City loft', 'Lake house', 'Weekend away', 'Rooftop evening', 'Harbour morning', 'Family week', 'Long stay', 'Downtown'] }, prize: 'discount', off: 'off your stay' };
export const GAME_TEXT = {
  kicker: 'BOOOK prize game', start: 'Play now', starting: 'Starting...', rules: 'One play a visit. Every play wins; the chances of each prize differ.', loading: 'Getting the game ready...',
  won: 'You won', where: 'Tell us where to send your code.', name: 'First name', email: 'Email', offers: 'Send me BOOOK offers by email. Unsubscribe any time.', send: 'Email my code', sending: 'Sending...',
  missing: 'Still needed: your first name and an email address.', failed: 'The game could not start. Please try again.', code: 'Your code', after: 'It is in your inbox too. Quote it in your stay request and we take it off your first stay.'
};
/** What a claim still needs before it is sent, or null. */
export const claimMissing = (f: { name: string; email: string }): string | null => (f.name.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.trim()) ? null : GAME_TEXT.missing);
/** The conditions the app shows under the game. The stores ask who runs a prize game, and that Apple does not (App Review 5.3). */
export const gameConditions = (codeDays: number): string[] => [
  GAME_TEXT.rules, `Free to play. A code works once, and ends ${codeDays === 1 ? '1 day' : `${codeDays} days`} after you play.`,
  'BOOOK runs this game. Apple and Google are not sponsors of it and take no part in it.'
];
