import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { Circle, G, Path, Rect, Svg, Text as SvgText } from 'react-native-svg';
import { plinkoPath, plinkoSlots, shortScale, slotStops, slotStrip, wheelSlices, wheelStop } from '@almash/kit/games/play';
import { Act, BLACK, BRONZE, DEEP, GOLD, Mark, move, Stage, useFit, useLater, useValue, WHITE, type GameProps } from './parts';

const names = (l: Array<{ label: string }>) => [...new Set(l.map((s) => s.label))].join(', ');

/** Spin the wheel: it turns five times and stops inside a slice that shows the prize. */
export function Wheel({ prize, prizes, reduced, onReveal }: GameProps) {
  const [slices] = useState(() => wheelSlices(prizes)), [state, setState] = useState<'idle' | 'spinning' | 'done'>('idle');
  const deg = useValue(), later = useLater(), w = useFit(280), size = 360 / slices.length;
  const at = (a: number) => { const r = ((a - 90) * Math.PI) / 180; return `${100 + 96 * Math.cos(r)},${100 + 96 * Math.sin(r)}`; };
  const spin = () => {
    setState('spinning');
    move(deg, wheelStop(slices, prize.key, Math.random).degrees, 5000, reduced, Easing.bezier(0.12, 0.6, 0.1, 1), () => { setState('done'); later(reduced ? 600 : 1500, onReveal); });
  };
  return (
    <Stage say={state === 'spinning' ? 'Spinning...' : state === 'done' ? 'It stopped on ' : ''} win={state === 'done' ? prize.label : undefined} actions={<Act title="Spin the wheel" off={state !== 'idle'} onPress={spin} />}>
      <View accessible accessibilityRole="image" accessibilityLabel={`A prize wheel with ${slices.length} slices: ${names(slices)}`} style={{ width: w, height: w + 8, paddingTop: 8 }}>
        <Animated.View style={{ width: w, height: w, transform: [{ rotate: deg.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] }) }] }}>
          <Svg width={w} height={w} viewBox="0 0 200 200">
            <Circle cx={100} cy={100} r={98.5} fill={BLACK} stroke={GOLD} strokeWidth={1.5} />
            {slices.map((s, i) => {
              const gold = s.key !== slices[0]!.key, fill = gold ? GOLD : i % 4 === 0 ? BLACK : WHITE;
              return (<G key={i}><Path d={`M100,100 L${at(i * size)} A96,96 0 0,1 ${at((i + 1) * size)} Z`} fill={fill} stroke={BLACK} strokeWidth={1} />
                <SvgText x={100} y={30} transform={`rotate(${i * size + size / 2} 100 100)`} textAnchor="middle" fontSize={13 * shortScale(s.short)} fontWeight="800" fill={fill === BLACK ? WHITE : BLACK}>{s.short}</SvgText></G>);
            })}
            <Circle cx={100} cy={100} r={16} fill={WHITE} stroke={BLACK} strokeWidth={3} />
          </Svg>
        </Animated.View>
        <View style={{ position: 'absolute', top: 0, left: w / 2 - 14, width: 0, height: 0, borderLeftWidth: 14, borderRightWidth: 14, borderTopWidth: 26, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: BRONZE }} />
      </View>
    </Stage>
  );
}

const PEGS = 8, W = 300, TOP = 26, GAP = 26, DX = W / (PEGS + 2), H = TOP + GAP * (PEGS + 1) + 40;
/** Plinko: the disc bounces down eight rows of pegs into a slot that shows the prize. */
export function Plinko({ prize, prizes, reduced, onReveal }: GameProps) {
  const [slots] = useState(() => plinkoSlots(prizes, PEGS)), [path, setPath] = useState<{ slot: number; moves: boolean[] } | null>(null), [done, setDone] = useState(false);
  const x = useValue(W / 2), y = useValue(10), later = useLater(), w = useFit(W), k = w / W;
  const drop = () => {
    const p = plinkoPath(slots, prize.key, Math.random); setPath(p);
    const spot = (n: number) => ({ x: W / 2 + (p.moves.slice(0, n).filter(Boolean).length - n / 2) * DX, y: TOP + GAP * n + (n === PEGS ? 12 : 0) });
    const end = () => { setDone(true); later(reduced ? 700 : 1500, onReveal); };
    if (reduced) { x.setValue(spot(PEGS).x); y.setValue(spot(PEGS).y); end(); return; }
    const to = (v: Animated.Value, n: number, easing: (n: number) => number) => Animated.timing(v, { toValue: n, duration: 220, easing, useNativeDriver: true });
    Animated.sequence(Array.from({ length: PEGS + 1 }, (_, n) => Animated.parallel([to(x, spot(n).x, Easing.out(Easing.quad)), to(y, spot(n).y, Easing.in(Easing.quad))]))).start(({ finished }) => { if (finished) end(); });
  };
  return (
    <Stage say={done ? 'It landed on ' : path ? 'Bouncing...' : ''} win={done ? prize.label : undefined} actions={<Act title="Drop the disc" off={!!path} onPress={drop} />}>
      <View accessible accessibilityRole="image" accessibilityLabel={`A board with ${slots.length} prize slots: ${slots.map((s) => s.short).join(', ')}`} style={{ width: w, height: H * k }}>
        <Svg width={w} height={H * k} viewBox={`0 0 ${W} ${H}`}>
          <Rect x={0.75} y={0.75} width={W - 1.5} height={H - 1.5} fill={BLACK} stroke={GOLD} strokeWidth={1.5} />
          {Array.from({ length: PEGS }, (_, r) => Array.from({ length: r + 3 }, (_, n) => <Circle key={`${r}-${n}`} cx={W / 2 + (n - (r + 2) / 2) * DX} cy={TOP + GAP * r + GAP / 2} r={3.2} fill={WHITE} opacity={0.85} />))}
          {slots.map((s, i) => {
            const cx = W / 2 + (i - PEGS / 2) * DX, hit = done && path?.slot === i, mid = i === PEGS / 2;
            return (<G key={i}><Rect x={cx - DX / 2 + 2} y={H - 40} width={DX - 4} height={32} fill={hit ? WHITE : mid ? GOLD : '#2A2A2A'} />
              <SvgText x={cx} y={H - 19} textAnchor="middle" fontSize={10.5 * shortScale(s.short)} fontWeight="800" fill={hit || mid ? BLACK : WHITE}>{s.short}</SvgText></G>);
          })}
        </Svg>
        <Animated.View style={{ position: 'absolute', left: -9, top: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: GOLD, borderWidth: 2.5, borderColor: WHITE, transform: [{ translateX: Animated.multiply(x, k) }, { translateY: Animated.multiply(y, k) }] }} />
      </View>
    </Stage>
  );
}

// one copy of the strip more than the reel turns, so there is a row under the last stop
const ROW = 44, REPEAT = 4;
function Reel({ strip, stop, i, reduced }: { strip: GameProps['prizes']; stop: number | null; i: number; reduced: boolean }) {
  const y = useValue(-i * ROW);
  useEffect(() => { if (stop !== null) move(y, -((REPEAT - 1) * strip.length + stop - 1) * ROW, 1300 + i * 600, reduced, Easing.bezier(0.15, 0.7, 0.25, 1.04)); }, [stop, i, reduced, strip, y]);
  return (
    <View style={{ width: 82, height: ROW * 3, overflow: 'hidden', backgroundColor: WHITE }}>
      <Animated.View style={{ transform: [{ translateY: y }] }}>
        {Array.from({ length: REPEAT + 1 }, (_, k) => strip.map((s, j) => <View key={`${k}-${j}`} style={{ height: ROW, justifyContent: 'center' }}><Mark size={18 * shortScale(s.short)} color={s.key === strip[0]!.key ? BLACK : DEEP}>{s.short}</Mark></View>))}
      </Animated.View>
    </View>
  );
}
/** The slot machine: three reels stop one after another on the prize, three in a row on the middle line. */
export function Slots({ prize, prizes, reduced, onReveal }: GameProps) {
  const [strip] = useState(() => slotStrip(prizes)), [stops, setStops] = useState<number[] | null>(null), [done, setDone] = useState(false), later = useLater();
  const pull = () => { setStops(slotStops(strip, prize.key, Math.random)); later(reduced ? 0 : 2550, () => setDone(true)); later(reduced ? 700 : 3700, onReveal); };
  return (
    <Stage say={done ? 'Three in a row: ' : stops ? 'Spinning...' : 'Pull the lever. Every spin wins.'} win={done ? prize.label : undefined} actions={<Act title="Pull the lever" off={!!stops} onPress={pull} />}>
      <View accessible accessibilityRole="image" accessibilityLabel={done ? `Three reels showing ${prize.short}, ${prize.short}, ${prize.short}` : `Three reels with the prizes ${names(strip)}`} style={{ flexDirection: 'row', gap: 6, padding: 10, backgroundColor: GOLD, borderWidth: 3, borderColor: BRONZE }}>
        {[0, 1, 2].map((i) => <Reel key={i} i={i} strip={strip} stop={stops ? stops[i]! : null} reduced={reduced} />)}
        <View style={{ position: 'absolute', left: 4, right: 4, top: 10 + ROW - 1, height: ROW + 2, borderWidth: 2, borderColor: BLACK }} />
      </View>
    </Stage>
  );
}
