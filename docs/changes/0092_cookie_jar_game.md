# 0092: cookie jar game (almash REQ-111, CarmaCars REQ-1250)

- A twelfth prize game, "Guess the cookies": three guesses, the count runs up, every guess wins. The game is the kit's (`@almash/kit/games/Jar`, kit 0.45.1, already installed); Boook adds its title and pitch (`PrizeGame.tsx`).
- `app.game_play.game` accepts `jar`; the `game_kinds` setting gains it. Remove it in Settings to turn it off.
- The prize is still the one the database drew; the jar is for show.
- Backward compatible: the old image ignores a game name it has no file for.
- Test: db/tests/08_leftovers.sql (twelve games on, the jar can be played), tests/smoke/run.ts, src/features/games/rules.test.ts. Schema marker 0092.
