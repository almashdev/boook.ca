import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { PrizeWord } from '@almash/kit/games/play';
import { Button, useTheme } from '../../ui';
import { space, type } from '../../theme';

// What every game shares. The prize comes from the server before the game opens; a game only shows it and then calls onReveal.
export interface GameProps { prize: PrizeWord; prizes: PrizeWord[]; reduced: boolean; onReveal: () => void }
/** The colours of the drawn things themselves: the same in light and dark. */
export const GOLD = '#C9A84C', BRONZE = '#8A6D22', BLACK = '#0A0A0A', WHITE = '#FFFFFF', DEEP = '#7A5F14';

/** Timers that stop when the person leaves the game. */
export function useLater() {
  const all = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => all.current.forEach(clearTimeout), []);
  return (ms: number, fn: () => void) => { all.current.push(setTimeout(fn, ms)); };
}
export const useValue = (from = 0) => useState(() => new Animated.Value(from))[0];
/** Moves a value; at once when the person asked for less motion. */
export function move(v: Animated.Value, to: number, ms: number, reduced: boolean, easing: (n: number) => number = Easing.bezier(0.2, 0.8, 0.2, 1), then?: () => void) {
  if (reduced) { v.setValue(to); then?.(); return; }
  Animated.timing(v, { toValue: to, duration: ms, easing, useNativeDriver: true }).start(({ finished }) => { if (finished) then?.(); });
}
/** How wide a drawn thing may be: its full size, or what a small phone has. */
export const useFit = (full: number) => Math.min(full, useWindowDimensions().width - 2 * space.l);

/** The game with its line of words and its buttons under it. `say` and `win` are read aloud when they change. */
export function Stage({ children, say, win, tail = '', actions }: { children: ReactNode; say: string; win?: string; tail?: string; actions?: ReactNode }) {
  const { c } = useTheme(), words = `${say}${win ?? ''}${tail}`, first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (Platform.OS === 'ios' && words) AccessibilityInfo.announceForAccessibility(words); }, [words]);
  return (
    <View style={{ alignItems: 'center', gap: space.l }}>
      <View style={{ minHeight: 260, justifyContent: 'center', alignItems: 'center' }}>{children}</View>
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: c.text, fontSize: type.body, lineHeight: 23, fontWeight: '700', textAlign: 'center' }}>{say}{win ? <Text style={{ color: c.accentInk }}>{win}</Text> : null}{tail}</Text>
      {actions ? <View style={{ width: '100%', maxWidth: 440, gap: space.s }}>{actions}</View> : null}
    </View>
  );
}
export const Act = ({ title, onPress, off = false, quiet = false }: { title: string; onPress: () => void; off?: boolean; quiet?: boolean }) => <View style={{ flex: 1 }}><Button title={title} kind={quiet ? 'quiet' : 'primary'} disabled={off} onPress={onPress} /></View>;
export const Side = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', gap: space.s }}>{children}</View>;
/** Words drawn on a thing: they keep their size, or they would not fit it. The line under the game says the same in the person's own text size. */
export const Mark = ({ children, size, color = BLACK, style }: { children: ReactNode; size: number; color?: string; style?: object }) => <Text allowFontScaling={false} style={[{ fontSize: size, fontWeight: '800', color, textAlign: 'center' }, style]}>{children}</Text>;

const BITS = [GOLD, BRONZE, '#F0DFA0', DEEP];
/** Falling paper over a won prize. Nothing with less motion. */
export function Confetti() {
  const { reduce } = useTheme(), { width } = useWindowDimensions(), v = useValue();
  const [bits] = useState(() => Array.from({ length: 36 }, (_, i) => ({ x: Math.random(), late: Math.random() * 0.35, turn: Math.random() * 720 - 360, fall: 280 + Math.random() * 260, color: BITS[i % BITS.length]! })));
  useEffect(() => { if (!reduce) move(v, 1, 2400, false, Easing.linear); }, [reduce, v]);
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 2 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {bits.map((b, i) => <Animated.View key={i} style={{ position: 'absolute', top: -20, left: b.x * Math.min(width - 40, 720), width: 8, height: 12, backgroundColor: b.color,
        opacity: v.interpolate({ inputRange: [0, b.late, b.late + 0.01, 0.8, 1], outputRange: [0, 0, 1, 1, 0] }),
        transform: [{ translateY: v.interpolate({ inputRange: [b.late, 1], outputRange: [0, b.fall], extrapolate: 'clamp' }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${b.turn}deg`] }) }] }} />)}
    </View>
  );
}
