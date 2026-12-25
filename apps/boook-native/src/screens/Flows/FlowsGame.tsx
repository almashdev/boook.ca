import { useEffect, useState, type ComponentType } from 'react';
import { Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { addSeen, GAMES, nextGame, type GameKind } from '../../../../../src/features/games/rules.ts';
import type { Play } from '../../../../../src/features/games/types.ts';
import { claimMissing, GAME_TEXT as T, GAME_WORDS, gameConditions } from '../../../../../src/features/games/words.ts';
import { Button, Card, Empty, Field, H1, H2, Icon, Note, P, Pressy, Screen, success, useTheme } from '../../ui';
import { HIT, space, type } from '../../theme';
import type { SiteFacts } from '../../api-flows';
import { Blackjack, Pack, Scratch } from '../Games/cards';
import { Confetti, type GameProps } from '../Games/parts';
import { Coin, Cups, Dice, Drop, Jar, Mystery } from '../Games/pick';
import { Plinko, Slots, Wheel } from '../Games/spin';
import { playedNow, type Played } from '../Games/logic';
import { captureSent, captureTyped } from './leads';
import { flows, useGo } from './flowsApi';
import { torontoToday } from './logic';
import { Loaded, Tick, useLoad } from './parts';

// The website's prize games in the app: the same order, words, limits and form (src/features/games), and the same draw. The
// server draws the prize before a game starts; the game here only shows it.
type Rules = NonNullable<SiteFacts['game']>;
const DRAWN: Record<GameKind, ComponentType<GameProps>> = { wheel: Wheel, scratch: Scratch, blackjack: Blackjack, cups: Cups, plinko: Plinko, pack: Pack, coin: Coin, dice: Dice, slots: Slots, drop: Drop, mystery: Mystery, jar: Jar };
const MEMORY = 'boook.games', opened = Date.now();
let played: Played | null = null, closedOn = '';
const kindsOn = (r: Rules) => GAMES.filter((g) => r.kinds.includes(g));
type Memory = { seen?: GameKind[]; last?: GameKind };
const memory = async (): Promise<Memory> => { try { return JSON.parse((await SecureStore.getItemAsync(MEMORY)) ?? '{}') as Memory; } catch { return {}; } };
/** The game that comes next on this phone, or the one a link names when it is on. */
async function pickGame(on: GameKind[], named?: string): Promise<GameKind> {
  const m = await memory();
  return on.find((g) => g === named) ?? nextGame({ seen: m.seen, last: m.last, on, r: Math.random }) ?? on[0]!;
}

/** The offer at the foot of the Book list: after the seconds the website waits, once a visit; closed, it stays away. */
export function GameOffer({ rules }: { rules: Rules | null | undefined }) {
  const { c } = useTheme(), go = useGo(), [game, setGame] = useState<GameKind | null>(null);
  useEffect(() => {
    const on = rules ? kindsOn(rules) : [];
    if (!rules || !on.length) return;
    const t = setTimeout(() => { if (closedOn !== torontoToday() && !playedNow(played, torontoToday())) void pickGame(on).then(setGame); }, Math.max(0, opened + rules.after_seconds * 1000 - Date.now()));
    return () => clearTimeout(t);
  }, [rules]);
  if (!game || !rules) return null;
  const away = () => { closedOn = torontoToday(); setGame(null); };
  return (
    <View testID="game-offer" style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingLeft: space.l, paddingRight: space.xs, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.card }}>
      <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{GAME_WORDS[game].title}</Text><Text style={{ color: c.text2, fontSize: type.small, lineHeight: 18 }}>{GAME_WORDS[game].pitch}</Text></View>
      <Button kind="accent" title={T.start} onPress={() => { away(); go(`/play?game=${game}`); }} />
      <Pressy onPress={away} label="Close the prize game"><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color={c.text2} /></View></Pressy>
    </View>
  );
}

export function FlowsGame({ game }: { game?: string }) {
  const s = useLoad(async () => { const r = await flows.site(); return r.ok ? { ok: true as const, data: { rules: r.data.game && kindsOn(r.data.game).length ? r.data.game : null } } : r; });
  const go = useGo();
  return <Loaded s={s} lines={3}>{({ rules }) => (rules ? <Table rules={rules} named={game} />
    : <Screen><Empty title="The prize game is closed for now." body="Come back another day." /><Button title="See what you can book" onPress={() => go('/book')} /></Screen>)}</Loaded>;
}

function Table({ rules, named }: { rules: Rules; named?: string }) {
  const { c, reduce } = useTheme(), go = useGo(), [on] = useState(() => kindsOn(rules));
  const [mine, setMine] = useState(() => playedNow(played, torontoToday())), [game, setGame] = useState<GameKind | null>(null), [play, setPlay] = useState<Play | null>(null), [won, setWon] = useState(false);
  const [f, setF] = useState({ name: '', email: '' }), [offers, setOffers] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; void pickGame(on, named).then((g) => { if (live) setGame(g); }); return () => { live = false; }; }, [on, named]);
  const start = async () => {
    if (!game) return;
    setBusy(true); setError('');
    const r = await flows.play(game); setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    const m = await memory();
    await SecureStore.setItemAsync(MEMORY, JSON.stringify({ seen: addSeen(m.seen, game, on), last: game })).catch(() => {});
    setPlay(r.data);
  };
  const again = () => { setPlay(null); setWon(false); setError(''); void pickGame(on).then(setGame); };
  const claim = async () => {
    const missing = claimMissing(f);
    if (missing || !play || !game) { setError(missing ?? ''); return; }
    setBusy(true); setError('');
    const r = await flows.send('game_claim', { name: f.name, email: f.email, consent_marketing: offers, path: '/play', detail: { play_id: play.play_id, game } });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    captureSent('game_claim'); success(); played = { day: torontoToday(), code: r.data.code ?? '', prize: play.prize.label }; setMine(played);
  };
  const left = () => captureTyped('game_claim', f, '/play');
  if (!game && !mine) return null;
  const Game = game ? DRAWN[game] : null;
  return (
    <Screen>
      <View><Text style={{ color: c.accentInk, fontSize: type.small, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>{T.kicker}</Text><H1>{mine ? T.code : GAME_WORDS[game!].title}</H1></View>
      {mine ? (
        <Card>
          <P>{`${T.won} ${mine.prize}`}</P>
          <View style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: c.accent, backgroundColor: c.surface, padding: space.l }}><Text selectable style={{ color: c.text, fontSize: 26, fontWeight: '700', textAlign: 'center', letterSpacing: 1 }}>{mine.code}</Text></View>
          <P quiet>{T.after}</P>
          <Button title="See what you can book" onPress={() => go('/book')} />
        </Card>
      ) : won && play ? (
        <View testID="game-won"><Card>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{ color: c.text, fontSize: type.h2 }}>{T.won} <Text style={{ color: c.accentInk, fontWeight: '700' }}>{play.prize.label}</Text></Text>
          <P quiet>{T.where}</P>
          <Field label={T.name} value={f.name} onChangeText={(name) => setF((x) => ({ ...x, name }))} onBlur={left} autoComplete="given-name" textContentType="givenName" autoCapitalize="words" />
          <Field label={T.email} value={f.email} onChangeText={(email) => setF((x) => ({ ...x, email }))} onBlur={left} keyboardType="email-address" inputMode="email" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} />
          {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
          <Tick on={offers} onChange={setOffers}>{T.offers}</Tick>
          {error ? <Note kind="bad">{error}</Note> : null}
          <Button title={busy ? T.sending : T.send} busy={busy} onPress={claim} />
          {/Play again/.test(error) ? <Button kind="quiet" title="Play again" onPress={again} /> : null}
        </Card></View>
      ) : play && Game ? <Game key={play.play_id + game} prize={play.prize} prizes={play.prizes} reduced={reduce} onReveal={() => { success(); setWon(true); }} /> : (
        <><P>{GAME_WORDS[game!].pitch}</P>{error ? <Note kind="bad">{error}</Note> : null}<Button kind="accent" title={busy ? T.starting : T.start} busy={busy} onPress={start} /></>)}
      <View style={{ gap: space.xs, paddingTop: space.m }}><H2>Conditions</H2>{gameConditions(rules.code_days).map((l) => <P key={l} quiet>{l}</P>)}</View>
      {won && !mine ? <Confetti /> : null}
    </Screen>
  );
}
