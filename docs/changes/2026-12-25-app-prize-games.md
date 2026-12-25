# Prize games in the phone app (REQ-120)

- Nine of the twelve prize games of the website are native screens in the app; blackjack, slots and the wheel stay on the website (`appGames`), because Google Play takes no casino-style game that gives prizes: `/play` (`Flows/FlowsGame.tsx`, drawings in `src/screens/Games`). They open from a bar at the foot of the Book list, after the seconds set for the website, and from Account, Prize game.
- One rule for both. The database draws the prize before a game starts (`app.game_draw`), now through `src/server/game.ts` for the website and the app. Order, words and the claim check are shared in `src/features/games`. Settings decide the same for both: on or off, which games, the seconds, the days a code lasts.
- The app claims with the website's form (`game_claim`), with the app's proof that it is the real app. Only the visitor that played may claim.
- One play a visit. In the app a visit ends when the app starts again or the day changes; until then the screen shows the code.
- The app adds conditions under the game: free, how long a code lasts, and that Apple and Google are not sponsors.
- The age rating answers for both stores change (contests: yes; simulated gambling: no): `docs/apps/store-listing.md`.
- `/play` in a browser goes to the home page, where the website offers the game.
- No migration.
