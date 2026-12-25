import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Defs, LinearGradient, Path, Stop, Svg } from 'react-native-svg';
import { coinFlip, cupSwaps, dieFace, jarCookies, jarRound, jarVerdict, MYSTERY_BOXES, shortScale, type CoinSide } from '@almash/kit/games/play';
import { GAME_LOOK } from '../../../../../src/features/games/words.ts';
import { useTheme } from '../../ui';
import { flip } from './logic';
import { Act, BLACK, BRONZE, DEEP, GOLD, Mark, move, Side, Stage, useFit, useLater, useValue, WHITE, type GameProps } from './parts';

const CUP = 90, STEP = 105;
function Cup({ at, up, ball, prize, off, onPress, reduced }: { at: number; up: boolean; ball: boolean; prize?: string; off: boolean; onPress: () => void; reduced: boolean }) {
  const x = useValue(at * STEP), lift = useValue(up ? -70 : 0);
  useEffect(() => { move(x, at * STEP, 380, reduced, Easing.bezier(0.5, 0, 0.3, 1)); }, [at, reduced, x]);
  useEffect(() => { move(lift, up ? -70 : 0, 300, reduced); }, [up, reduced, lift]);
  return (
    <Animated.View style={{ position: 'absolute', bottom: 6, left: 0, width: CUP, height: 116, transform: [{ translateX: x }] }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Cup ${at + 1} of 3`} accessibilityState={{ disabled: off }} disabled={off} onPress={onPress} style={{ flex: 1 }}>
        {ball ? <View style={{ position: 'absolute', bottom: 0, left: CUP / 2 - 15, width: 30, height: 30, borderRadius: 15, backgroundColor: '#B91C1C' }} /> : null}
        {prize ? <View style={{ position: 'absolute', bottom: 32, left: 0, right: 0, alignItems: 'center' }}><View style={{ backgroundColor: WHITE, paddingHorizontal: 6 }}><Mark size={18 * shortScale(prize)} color={DEEP}>{prize}</Mark></View></View> : null}
        <Animated.View style={{ transform: [{ translateY: lift }] }}><Svg width={CUP} height={112} viewBox="0 0 90 112"><Defs><LinearGradient id="cup" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#E0C878" /><Stop offset="1" stopColor={BRONZE} /></LinearGradient></Defs><Path d="M16,0 L74,0 L90,112 L0,112 Z" fill="url(#cup)" /><Path d="M1.5,102 L88.5,102 L90,112 L0,112 Z" fill="#000000" opacity={0.25} /></Svg></Animated.View>
      </Pressable>
    </Animated.View>
  );
}
/** Watch the cups, then pick one. Whichever is picked shows the prize. */
export function Cups({ prize, reduced, onReveal }: GameProps) {
  const [place, setPlace] = useState([0, 1, 2]), [phase, setPhase] = useState<'show' | 'shuffling' | 'pick' | 'done'>('show'), [picked, setPicked] = useState<number | null>(null), later = useLater(), w = useFit(300);
  const shuffle = () => {
    const swaps = cupSwaps(Math.random), swap = ([a, b]: [number, number]) => setPlace((p) => p.map((x) => (x === a ? b : x === b ? a : x)));
    if (reduced) { swaps.forEach(swap); setPhase('pick'); return; }
    setPhase('shuffling'); swaps.forEach((s, i) => later(400 + i * 400, () => swap(s))); later(400 + swaps.length * 400 + 200, () => setPhase('pick'));
  };
  const pick = (cup: number) => { setPicked(cup); setPhase('done'); later(reduced ? 700 : 1600, onReveal); };
  // left to right for a screen reader, once they stand still
  const order = phase === 'pick' || phase === 'done' ? [0, 1, 2].sort((a, b) => place[a]! - place[b]!) : [0, 1, 2];
  return (
    <Stage say={phase === 'show' ? 'The ball is under the middle cup.' : phase === 'shuffling' ? 'Shuffling...' : phase === 'pick' ? 'Pick a cup.' : 'You found '} win={phase === 'done' ? prize.label : undefined} actions={phase === 'show' ? <Act title="Shuffle the cups" onPress={shuffle} /> : undefined}>
      <View style={{ width: w, height: 205 }}><View style={{ width: 300, height: 205, transformOrigin: 'left bottom', transform: [{ scale: w / 300 }] }}>
        {order.map((cup) => <Cup key={cup} at={place[cup]!} up={(phase === 'show' && cup === 1) || picked === cup} ball={(phase === 'show' && cup === 1) || picked === cup} prize={picked === cup ? prize.short : undefined} off={phase !== 'pick'} onPress={() => pick(cup)} reduced={reduced} />)}
      </View></View>
    </Stage>
  );
}

function Box({ i, state, off, prize, onPress, reduced }: { i: number; state: 'shut' | 'shaking' | 'open'; off: boolean; prize: string; onPress: () => void; reduced: boolean }) {
  const lid = useValue(), shake = useValue();
  useEffect(() => {
    if (state === 'open') { shake.setValue(0); move(lid, 1, 450, reduced); }
    if (state !== 'shaking' || reduced) return;
    const to = (v: number) => Animated.timing(shake, { toValue: v, duration: 45, easing: Easing.linear, useNativeDriver: true }), run = Animated.loop(Animated.sequence([to(-1), to(0), to(1), to(0)]));
    run.start(); return () => run.stop();
  }, [state, reduced, lid, shake]);
  return (
    <Animated.View style={{ transform: [{ rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-5deg', '5deg'] }) }] }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Box ${i + 1} of ${MYSTERY_BOXES}`} accessibilityState={{ disabled: off }} disabled={off} onPress={onPress} style={{ width: 88, height: 100 }}>
        <View style={{ position: 'absolute', left: 4, right: 4, bottom: 0, height: 68, backgroundColor: state === 'open' ? WHITE : GOLD, borderWidth: 3, borderColor: BRONZE, alignItems: 'center', justifyContent: 'center' }}>
          {state === 'open' ? <Mark size={20 * shortScale(prize)} color={DEEP}>{prize}</Mark> : <View style={{ width: 26, height: '100%', backgroundColor: BLACK, justifyContent: 'center' }}><Mark size={24} color={WHITE}>?</Mark></View>}
        </View>
        <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 18, height: 20, backgroundColor: '#2A2A2A', borderWidth: 2, borderColor: GOLD, transform: [{ translateY: lid.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) }, { rotate: lid.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-14deg'] }) }] }} />
      </Pressable>
    </Animated.View>
  );
}
/** Three boxes: the one that is picked opens on the prize. */
export function Mystery({ prize, reduced, onReveal }: GameProps) {
  const [picked, setPicked] = useState<number | null>(null), [open, setOpen] = useState(false), later = useLater();
  const pick = (i: number) => { setPicked(i); later(reduced ? 50 : 1100, () => setOpen(true)); later(reduced ? 700 : 2500, onReveal); };
  return (
    <Stage say={open ? `Box ${picked! + 1} holds ` : picked !== null ? 'Opening...' : `Pick a box. Every box holds a ${GAME_LOOK.prize}.`} win={open ? prize.label : undefined}>
      <View style={{ flexDirection: 'row', gap: 10 }}>{Array.from({ length: MYSTERY_BOXES }, (_, i) => <Box key={i} i={i} state={picked !== i ? 'shut' : open ? 'open' : 'shaking'} off={picked !== null} prize={prize.short} onPress={() => pick(i)} reduced={reduced} />)}</View>
    </Stage>
  );
}

/** Heads or tails: right or wrong, the prize is the one the server drew. */
export function Coin({ prize, reduced, onReveal }: GameProps) {
  const [call, setCall] = useState<CoinSide | null>(null), [side, setSide] = useState<CoinSide | null>(null), [lands, setLands] = useState<CoinSide>('heads'), v = useValue(), later = useLater();
  const toss = (c: CoinSide) => { const s = coinFlip(Math.random); setCall(c); setLands(s); move(v, 1, 1700, reduced, Easing.bezier(0.3, 0.1, 0.3, 1)); later(reduced ? 50 : 1700, () => setSide(s)); later(reduced ? 700 : 3000, onReveal); };
  const f = flip(lands === 'heads' ? 8 : 7), turn = (outputRange: number[]) => v.interpolate({ inputRange: f.input, outputRange });
  const face = (on: number[], bg: string, ink: string, mark: string, name: string) => (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: turn(on), borderRadius: 66, borderWidth: 6, borderColor: BRONZE, backgroundColor: bg, justifyContent: 'center' }]}><Mark size={38} color={ink}>{mark}</Mark><Mark size={13} color={ink} style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>{name}</Mark></Animated.View>);
  return (
    <Stage say={side ? `It landed on ${side}. ${side === call ? 'Good call! You' : 'Not this time, but you'} win ` : call ? `You called ${call}. Flipping...` : 'Call it: heads or tails?'} win={side ? prize.label : undefined}
      actions={<Side><Act title="Heads" off={!!call} onPress={() => toss('heads')} /><Act quiet title="Tails" off={!!call} onPress={() => toss('tails')} /></Side>}>
      <Animated.View accessible accessibilityRole="image" accessibilityLabel={side ? `A coin showing ${side}` : 'A coin'} style={{ width: 132, height: 132, transform: [{ translateY: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -60, 0] }) }, { scaleX: turn(f.scaleX) }] }}>
        {face(f.front, GOLD, BLACK, GAME_LOOK.mark, 'Heads')}{face(f.back, '#1A1A1A', WHITE, '★', 'Tails')}
      </Animated.View>
    </Stage>
  );
}

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
/** Two dice: every roll wins the prize the server drew. */
export function Dice({ prize, reduced, onReveal }: GameProps) {
  const [faces, setFaces] = useState<[number, number]>([1, 6]), [state, setState] = useState<'idle' | 'rolling' | 'done'>('idle'), v = useValue(), later = useLater();
  const two = (): [number, number] => [dieFace(Math.random), dieFace(Math.random)];
  const roll = () => {
    if (reduced) { setFaces(two()); setState('done'); later(700, onReveal); return; }
    setState('rolling'); move(v, 1, 1380, false, Easing.out(Easing.quad));
    for (let i = 1; i <= 12; i++) later(i * 110, () => setFaces(two()));
    later(1380, () => setState('done')); later(2820, onReveal);
  };
  return (
    <Stage say={state === 'done' ? `You rolled ${faces[0]} and ${faces[1]}. Every roll wins ` : state === 'rolling' ? 'Rolling...' : 'Roll the dice. Every roll wins.'} win={state === 'done' ? prize.label : undefined} actions={<Act title="Roll the dice" off={state !== 'idle'} onPress={roll} />}>
      <View style={{ flexDirection: 'row', gap: 22 }}>{faces.map((n, i) => (
        <Animated.View key={i} accessible accessibilityRole="image" accessibilityLabel={`A die showing ${n}`} style={{ width: 78, height: 78, padding: 8, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: WHITE, borderWidth: 3, borderColor: BRONZE,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 0.2, 0.4, 0.6, 0.75, 0.9, 1], outputRange: [0, -34, 0, -22, 0, -8, 0] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', i ? '-720deg' : '720deg'] }) }] }}>
          {Array.from({ length: 9 }, (_, k) => <View key={k} style={{ width: '33.33%', height: '33.33%', alignItems: 'center', justifyContent: 'center' }}>{PIPS[n]!.includes(k) ? <View style={{ width: 13, height: 13, borderRadius: 7, backgroundColor: BLACK }} /> : null}</View>)}
        </Animated.View>))}</View>
    </Stage>
  );
}

const Ball = ({ x, y, turn }: { x: number; y: number; turn: string }) => <View style={{ position: 'absolute', left: x, bottom: y, width: 32, height: 32, borderRadius: 16, overflow: 'hidden', backgroundColor: WHITE, borderWidth: 2, borderColor: BLACK, transform: [{ rotate: turn }] }}><View style={{ height: 14, backgroundColor: GOLD }} /></View>;
/** The capsule machine: turn the handle, a capsule drops and opens on the prize. */
export function Drop({ prize, reduced, onReveal }: GameProps) {
  const [phase, setPhase] = useState<'idle' | 'turning' | 'dropped' | 'open'>('idle'), handle = useValue(), fall = useValue(), pop = useValue(), later = useLater();
  const turn = () => {
    if (reduced) { fall.setValue(1); pop.setValue(1); setPhase('open'); later(700, onReveal); return; }
    setPhase('turning'); move(handle, 1, 800, false, Easing.inOut(Easing.quad));
    later(900, () => { setPhase('dropped'); move(fall, 1, 900, false, Easing.bounce); });
    later(2100, () => { setPhase('open'); move(pop, 1, 500, false); }); later(3300, onReveal);
  };
  const half = { position: 'absolute' as const, left: 0, right: 0, height: 28, borderWidth: 3, borderColor: BLACK };
  return (
    <Stage say={phase === 'open' ? 'Your capsule holds ' : phase === 'idle' ? 'Turn the handle for a prize capsule.' : 'Here it comes...'} win={phase === 'open' ? prize.label : undefined} actions={<Act title="Turn the handle" off={phase !== 'idle'} onPress={turn} />}>
      <View accessible accessibilityRole="image" accessibilityLabel={phase === 'open' ? `An open capsule: ${prize.label}` : 'A capsule machine'} style={{ width: 170, height: 292 }}>
        <View style={{ position: 'absolute', left: 10, top: 0, width: 150, height: 120, borderTopLeftRadius: 75, borderTopRightRadius: 75, backgroundColor: '#E6F0FF', borderWidth: 4, borderColor: BRONZE, overflow: 'hidden' }}>
          {Array.from({ length: 9 }, (_, i) => <Ball key={i} x={i < 4 ? 4 + i * 34 : i < 7 ? 20 + (i - 4) * 34 : 38 + (i - 7) * 34} y={i < 4 ? 0 : i < 7 ? 27 : 54} turn={`${(i * 47) % 90 - 45}deg`} />)}
        </View>
        <View style={{ position: 'absolute', left: 22, top: 116, width: 126, height: 110, backgroundColor: GOLD, borderWidth: 4, borderColor: BRONZE }}>
          <Animated.View style={{ position: 'absolute', left: 12, top: 14, width: 40, height: 40, borderRadius: 20, backgroundColor: WHITE, borderWidth: 4, borderColor: BLACK, alignItems: 'center', transform: [{ rotate: handle.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}><View style={{ width: 7, height: 32, backgroundColor: BLACK }} /></Animated.View>
          <View style={{ position: 'absolute', right: 8, bottom: 0, width: 48, height: 46, backgroundColor: BLACK }} />
        </View>
        {phase === 'dropped' || phase === 'open' ? (
          <Animated.View style={{ position: 'absolute', left: 57, top: 222, width: 56, height: 56, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) }] }}>
            {phase === 'open' ? <View style={{ backgroundColor: WHITE, paddingHorizontal: 6, zIndex: 1 }}><Mark size={18 * shortScale(prize.short)} color={DEEP}>{prize.short}</Mark></View> : null}
            <Animated.View style={[half, { top: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: GOLD, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [0, -22] }) }, { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-18deg'] }) }] }]} />
            <Animated.View style={[half, { bottom: 0, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, backgroundColor: WHITE, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [0, 14] }) }] }]} />
          </Animated.View>) : null}
      </View>
    </Stage>
  );
}

const Crumb = ({ x, y }: { x: number; y: number }) => <View style={{ position: 'absolute', left: x, top: y, width: 3, height: 3, borderRadius: 2, backgroundColor: '#3A2210' }} />;
/** The cookie jar: three guesses; right or not, the prize is the one the server drew. */
export function Jar({ prize, reduced, onReveal }: GameProps) {
  const { c } = useTheme(), [round] = useState(() => jarRound(Math.random)), [cookies] = useState(() => jarCookies(round.count, Math.random)), [guess, setGuess] = useState<number | null>(null), [shown, setShown] = useState(0), lid = useValue(), later = useLater();
  const pick = (g: number) => {
    setGuess(g); move(lid, 1, 300, reduced);
    if (reduced) { setShown(round.count); later(700, onReveal); return; }
    const step = Math.max(1, Math.ceil(round.count / 24)), ticks = Math.ceil(round.count / step);
    for (let i = 1; i <= ticks; i++) later(400 + (i - 1) * 45, () => setShown(Math.min(i * step, round.count)));
    later(400 + (ticks - 1) * 45 + 1200, onReveal);
  };
  const done = guess !== null && shown >= round.count, how = guess === null ? null : jarVerdict(guess, round.count);
  return (
    <Stage say={done ? `${how === 'spot' ? 'Spot on! There' : how === 'close' ? 'So close! There' : 'Not quite, but there'} were ${round.count} cookies. You win ` : guess !== null ? 'Counting the cookies...' : `How many cookies are in the jar? Every guess wins a ${GAME_LOOK.prize}.`} win={done ? prize.label : undefined}
      actions={<Side>{round.choices.map((g) => <Act key={g} title={String(g)} off={guess !== null} onPress={() => pick(g)} />)}</Side>}>
      <View accessible accessibilityRole="image" accessibilityLabel="A jar of cookies" style={{ width: 160, height: 224, justifyContent: 'flex-end' }}>
        <View style={{ height: 180, borderWidth: 4, borderColor: c.text2, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, backgroundColor: '#F4F9FF', overflow: 'hidden' }}>
          {cookies.map((k, i) => <View key={i} style={{ position: 'absolute', left: `${k.x}%`, bottom: `${k.y}%`, marginLeft: -9, width: 17, height: 17, borderRadius: 9, backgroundColor: '#B8793A', borderWidth: 1.5, borderColor: '#6B3F17', opacity: guess === null || i < shown ? 1 : 0.55, transform: [{ rotate: `${k.turn}deg` }] }}><Crumb x={3} y={3} /><Crumb x={8} y={7} /><Crumb x={4} y={9} /></View>)}
        </View>
        <Animated.View style={{ position: 'absolute', left: 14, right: 14, top: 24, height: 22, backgroundColor: '#6B3F17', borderWidth: 2, borderColor: GOLD, transform: [{ translateX: lid.interpolate({ inputRange: [0, 1], outputRange: [0, 30] }) }, { translateY: lid.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }, { rotate: lid.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '16deg'] }) }] }} />
        {guess !== null ? <View style={{ position: 'absolute', right: -6, bottom: -6, minWidth: 50, padding: 5, backgroundColor: BLACK, borderWidth: 1, borderColor: GOLD }}><Mark size={20} color={WHITE}>{shown}</Mark></View> : null}
      </View>
    </Stage>
  );
}
