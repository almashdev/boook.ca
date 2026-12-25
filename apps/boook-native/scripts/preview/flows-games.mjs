// The prize games: every game to its end by its own buttons, a claim that is refused, then the claim that gives the code.
export default ({ flow, eq, sql }) => {
  /** game: what to press after "Play now", in order. */
  const GAMES = { wheel: ['Spin the wheel'], blackjack: ['Stand', 'Claim your prize'], cups: ['Shuffle the cups', 'Cup 2 of 3'], plinko: ['Drop the disc'], pack: ['Tear it open'], coin: ['Tails'], dice: ['Roll the dice'], slots: ['Pull the lever'], drop: ['Turn the handle'], mystery: ['Box 3 of 3'], jar: [/^\d+$/], scratch: ['Reveal it for me'] };
  const last = () => sql(`select g.id, z.label, g.code from app.game_play g join app.game_prize z on z.id = g.prize_id order by g.drawn_at desc limit 1`).split('|');
  flow('visitor plays every prize game', async (open) => {
    for (const [game, steps] of Object.entries(GAMES)) {
      const v = await open('visitor', `/play?game=${game}`);
      await v.sees('Conditions'); await v.sees(/Apple and Google are not sponsors/); await v.tap('Play now');
      for (const s of steps) await v.tap(s);
      await v.sees('Tell us where to send your code.'); await v.sees(last()[1]);
      eq(`${game}: the play in the database`, sql(`select game from app.game_play where id = '${last()[0]}'`), game);
    }
  });
  flow('visitor claims a prize from the Book list', async (open) => {
    const mail = `wanda.${Date.now()}@example.test`, v = await open('visitor', '/book');
    await v.page.getByTestId('game-offer').waitFor({ timeout: 25_000 }); await v.shot('game-1-offer');
    await v.tap('Play now'); const at = await v.page.evaluate(() => document.body.innerText);
    if (!/Conditions/.test(at)) throw new Error('the offer did not open the game');
    const p = await open('visitor', '/play?game=coin');
    await p.tap('Play now'); await p.tap('Heads'); await p.tap('Email my code'); await p.sees('Still needed: your first name and an email address.');
    // someone else took this prize meanwhile: the words of the database, and a new game
    sql(`update app.game_play set claimed_at = now() where id = '${last()[0]}'`);
    await p.type('First name', 'Wanda'); await p.type('Email', mail); await p.tap('Email my code');
    await p.sees(/Play again for a new one/); await p.shot('game-2-refused'); await p.tap('Play again'); await p.tap('Play now');
    const now = await p.page.evaluate(() => document.body.innerText), step = Object.values(GAMES).find((s) => typeof s[0] === 'string' && now.includes(s[0]));
    if (step) for (const s of step) await p.tap(s); else await p.tap(/^(\d+|Box 1 of 3|Tails)$/);
    await p.sees('Tell us where to send your code.'); await p.shot('game-3-won'); await p.tap('Email my code');
    const [, label, code] = last(); await p.sees(code); await p.sees(`You won ${label}`); await p.shot('game-4-code');
    eq('the email', sql(`select count(*) from app.notification_outbox where to_address = '${mail}' and subject like 'Your BOOOK prize%'`), 1);
    eq('the lead', sql(`select count(*) from app.lead where email = '${mail}' and form = 'game_claim' and detail ->> 'code' = '${code}'`), 1);
    await p.go('/play'); await p.sees(code);   // one play a visit: the code is still there
  });
};
