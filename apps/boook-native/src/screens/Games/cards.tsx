import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import { Defs, LinearGradient, Mask, Path, Rect, Stop, Svg } from 'react-native-svg';
import { deck, handValue, packCards, settle, shortScale, tearProgress, TORN, type HandResult, type PackCard } from '@almash/kit/games/play';
import { GAME_LOOK } from '../../../../../src/features/games/words.ts';
import { useStaysOpen } from '../../nav/stays-open';
import { flip, rubbed, uncovered } from './logic';
import { Act, BLACK, BRONZE, DEEP, GOLD, Mark, move, Side, Stage, useFit, useLater, useValue, WHITE, type GameProps } from './parts';

/** Scratch to reveal: rub the silver layer off, or press the button (for a person who cannot rub). */
export function Scratch({ prize, reduced, onReveal }: GameProps) {
  const w = useFit(300), h = w / 2, later = useLater(), cover = useValue(1);
  const [line, setLine] = useState(''), [gone, setGone] = useState(false);
  const cells = useRef(new Set<number>()), over = useRef(false), box = useRef({ w, h });
  useEffect(() => { box.current = { w, h }; }, [w, h]);
  const reveal = () => { if (over.current) return; over.current = true; setGone(true); move(cover, 0, 400, reduced); later(reduced ? 600 : 1400, onReveal); };
  useStaysOpen();
  const act = useRef(reveal);
  useEffect(() => { act.current = reveal; });
  const [pan] = useState(() => {
    const rub = (start: boolean) => (e: { nativeEvent: { locationX: number; locationY: number } }) => {
      if (over.current) return;
      const { locationX: x, locationY: y } = e.nativeEvent, b = box.current;
      setLine((l) => `${l}${start || !l ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}${start ? `L${(x + 0.1).toFixed(1)},${y.toFixed(1)}` : ''}`);
      rubbed(x, y, b.w, b.h).forEach((c) => cells.current.add(c));
      if (uncovered(cells.current.size)) act.current();
    };
    return PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false, onShouldBlockNativeResponder: () => true, onPanResponderGrant: rub(true), onPanResponderMove: rub(false) });
  });
  return (
    <Stage say={gone ? 'You uncovered ' : 'Scratch the silver layer to see your prize.'} win={gone ? prize.label : undefined} actions={<Act quiet title="Reveal it for me" off={gone} onPress={reveal} />}>
      <View accessible accessibilityLabel={gone ? prize.label : 'A scratch card'} testID="scratch" {...pan.panHandlers} style={{ width: w, height: h, backgroundColor: GOLD, justifyContent: 'center' }}>
        <View pointerEvents="none"><Mark size={38 * shortScale(prize.short)}>{prize.short}</Mark><Mark size={14}>{GAME_LOOK.off}</Mark></View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: cover }]}>
          <Svg width={w} height={h}>
            <Defs>
              <LinearGradient id="silver" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#BDBDBD" /><Stop offset="0.5" stopColor="#E9E9E9" /><Stop offset="1" stopColor="#A9A9A9" /></LinearGradient>
              <Mask id="left" maskUnits="userSpaceOnUse" x={0} y={0} width={w} height={h}><Rect width={w} height={h} fill="#FFFFFF" />{line ? <Path d={line} stroke="#000000" strokeWidth={36} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}</Mask>
            </Defs>
            <Rect width={w} height={h} fill="url(#silver)" mask="url(#left)" />
          </Svg>
          {line ? null : <View style={[StyleSheet.absoluteFill, { justifyContent: 'center' }]}><Mark size={16} color="#444444">Scratch here</Mark></View>}
        </Animated.View>
      </View>
    </Stage>
  );
}

const SUITS = ['♠', '♥', '♦', '♣'], FACE: Record<number, [string, string]> = { 1: ['A', 'ace'], 11: ['J', 'jack'], 12: ['Q', 'queen'], 13: ['K', 'king'] };
const HAND: Record<HandResult, string> = { blackjack: 'Blackjack! You beat the dealer.', win: 'You beat the dealer.', push: 'A tie with the dealer.', lose: 'The dealer wins this one.', bust: 'Over 21. The dealer wins this one.' };
function PlayCard({ c, i, down, reduced }: { c: number; i: number; down?: boolean; reduced: boolean }) {
  const suit = SUITS[(c + i) % 4]!, v = useValue(reduced ? 1 : 0);
  useEffect(() => { move(v, 1, 220, reduced); }, [v, reduced]);
  return (
    <Animated.View accessible accessibilityLabel={down ? 'A card face down' : (FACE[c]?.[1] ?? String(c))} style={{ width: 44, height: 62, justifyContent: 'center', backgroundColor: down ? GOLD : WHITE, borderWidth: down ? 4 : 0, borderColor: BRONZE, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }] }}>
      {down ? <Mark size={16}>{GAME_LOOK.mark}</Mark> : <Mark size={17} color={suit === '♥' || suit === '♦' ? '#B91C1C' : BLACK}>{`${FACE[c]?.[0] ?? c}${suit}`}</Mark>}
    </Animated.View>
  );
}
/** One quick hand against the dealer. Win or lose, the prize is the one the server drew. */
export function Blackjack({ prize, reduced, onReveal }: GameProps) {
  const [cards] = useState(() => deck(Math.random)), next = useRef(4), w = useFit(360);
  const [player, setPlayer] = useState([cards[0]!, cards[2]!]), [dealer, setDealer] = useState([cards[1]!, cards[3]!]), [result, setResult] = useState<HandResult | null>(null);
  const draw = () => cards[next.current++ % 52]!;
  const finish = (hand: number[]) => { const s = settle(hand, dealer, draw); setDealer(s.dealer); setResult(s.result); };
  const hit = () => { const h = [...player, draw()]; setPlayer(h); if (handValue(h) >= 21) finish(h); };
  const mine = handValue(player);
  const hand = (label: string, list: number[], hide: boolean, off: number) => (
    <View style={{ gap: 6 }}><Mark size={13} color={WHITE} style={{ textAlign: 'left' }}>{label}</Mark><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, minHeight: 62 }}>{list.map((c, i) => <PlayCard key={i} c={c} i={i + off} down={hide && i === 1} reduced={reduced} />)}</View></View>);
  return (
    <Stage say={result ? `${HAND[result]} You still win ` : `You have ${mine}. Hit for another card or stand.`} win={result ? prize.label : undefined} tail={result ? '.' : ''}
      actions={result ? <Act title="Claim your prize" onPress={onReveal} /> : <Side><Act quiet title="Hit" onPress={hit} /><Act title="Stand" onPress={() => finish(player)} /></Side>}>
      <View style={{ width: w, padding: 12, gap: 12, backgroundColor: '#0F5132' }}>{hand(result ? `Dealer: ${handValue(dealer)}` : 'Dealer', dealer, !result, 1)}{hand(`You: ${mine}`, player, false, 0)}</View>
    </Stage>
  );
}

const F = flip(1);
function FanCard({ card, i, n, up, prize, reduced }: { card: PackCard; i: number; n: number; up: boolean; prize: GameProps['prize']; reduced: boolean }) {
  const v = useValue(), from = i - (n - 1) / 2, big = card.kind === 'prize';
  useEffect(() => { if (up) move(v, 1, 420, reduced); }, [up, v, reduced]);
  const turn = (outputRange: number[]) => v.interpolate({ inputRange: F.input, outputRange });
  return (
    <Animated.View style={{ position: 'absolute', left: '50%', top: 46, marginLeft: -52, width: 104, height: 148, zIndex: big && up ? 10 : i, transform: [{ translateX: big ? v.interpolate({ inputRange: [0, 1], outputRange: [from * 40, 0] }) : from * 40 }, { translateY: big ? v.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) : 0 }, { rotate: big ? v.interpolate({ inputRange: [0, 1], outputRange: [`${from * 7}deg`, '0deg'] }) : `${from * 7}deg` }, { scale: big ? v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) : 1 }, { scaleX: turn(F.scaleX) }] }}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: turn(F.front), backgroundColor: GOLD, borderWidth: 3, borderColor: WHITE, justifyContent: 'center' }]}><View style={{ margin: 6, flex: 1, borderWidth: 2, borderColor: BRONZE, justifyContent: 'center' }}><Mark size={22}>{GAME_LOOK.mark}</Mark></View></Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: turn(F.back), backgroundColor: WHITE, borderWidth: 3, borderColor: big ? GOLD : BLACK, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 6 }]}>
        {big && prize.rare ? <Svg style={StyleSheet.absoluteFill} width="100%" height="100%"><Defs><LinearGradient id="holo" x1="0" y1="0" x2="1" y2="1">{['#FFD6E8', '#C9F1FF', '#FFF7C2', '#D9FFD6', '#E5D4FF', '#FFD6E8'].map((s, k) => <Stop key={k} offset={String(k / 5)} stopColor={s} />)}</LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#holo)" /></Svg> : null}
        {card.kind === 'art' ? <><View style={{ width: 70, height: 54, backgroundColor: `hsl(${card.hue}, 60%, 45%)`, justifyContent: 'flex-end', padding: 9 }}><View style={{ height: 14, backgroundColor: '#111111' }} /></View><Mark size={11.5}>{card.title}</Mark></>
          : <><Mark size={27 * shortScale(prize.short)} color={DEEP}>{prize.short}</Mark><Mark size={11.5}>{prize.label}</Mark></>}
      </Animated.View>
    </Animated.View>
  );
}
/** The card pack: tear the strip (drag along it, or tap it), five cards turn one by one, the last is the prize. */
export function Pack({ prize, reduced, onReveal }: GameProps) {
  const [cards] = useState(() => packCards(Math.random, 5, GAME_LOOK.pack.art)), [torn, setTorn] = useState(0), [open, setOpen] = useState(false), [shown, setShown] = useState(0), later = useLater(), w = useFit(300);
  const over = useRef(false), at = useRef({ torn: 0, from: 0, x0: 0 });
  const tearOpen = () => {
    if (over.current) return;
    over.current = true; setTorn(1); setOpen(true);
    if (reduced) { setShown(cards.length); later(600, onReveal); return; }
    cards.forEach((_, i) => later(450 + i * 520, () => setShown(i + 1))); later(450 + cards.length * 520 + 1100, onReveal);
  };
  const tear = (t: number) => { if (t <= at.current.torn) return; at.current.torn = t; setTorn(t); if (t >= TORN) tearOpen(); };
  useStaysOpen();
  const act = useRef(tear);
  useEffect(() => { act.current = tear; });
  const [pan] = useState(() => PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false, onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => { at.current.from = at.current.torn; }, onPanResponderMove: (_e, g) => { if (Math.abs(g.dx) > 6) act.current(tearProgress(0, g.dx, 168)); },
    onPanResponderRelease: (_e, g) => { if (Math.abs(g.dx) <= 6) act.current(Math.min(1, at.current.from + 0.34)); } }));   // a tap tears a third
  const last = shown === cards.length, now = shown > 0 ? cards[shown - 1]! : null;
  return (
    <Stage say={last ? 'The last card: ' : now?.kind === 'art' ? `Card ${shown} of ${cards.length}: ${now.title}` : open ? 'Opening the pack...' : torn > 0 ? 'Keep tearing along the top' : 'Tear the strip along the top, or press the button'} win={last ? prize.label : undefined} actions={<Act title="Tear it open" off={open} onPress={tearOpen} />}>
      <View style={{ width: w, height: 250, alignItems: 'center', justifyContent: 'center' }}>
        {open ? <View style={{ width: w, height: 250, transform: [{ scale: Math.min(1, w / 290) }] }}>{cards.map((c, i) => <FanCard key={i} card={c} i={i} n={cards.length} up={i < shown} prize={prize} reduced={reduced} />)}</View> : (
          <View style={{ width: 168, height: 236, backgroundColor: BLACK, borderWidth: 2, borderColor: GOLD }}>
            <View accessible accessibilityRole="button" accessibilityLabel="Tear the strip along the top of the pack" onAccessibilityTap={tearOpen} testID="strip" {...pan.panHandlers} style={{ height: 46, backgroundColor: '#E6E6E6', borderBottomWidth: 2, borderStyle: 'dashed', borderColor: '#555555' }}>
              <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${torn * 100}%`, backgroundColor: BRONZE }} />
            </View>
            <View style={{ flex: 1, justifyContent: 'center', gap: 8 }}><Mark size={27} color={WHITE}>BOOOK</Mark><Mark size={12} color={GOLD} style={{ textTransform: 'uppercase', letterSpacing: 1.4 }}>{GAME_LOOK.pack.sub}</Mark><Mark size={12} color={WHITE}>5 cards inside</Mark></View>
          </View>)}
      </View>
    </Stage>
  );
}
