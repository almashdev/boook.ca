// The app's shared parts. Colours, motion, type and most components are the kit's (@almash/kit/native-app); the ones
// below are BOOOK's own because the kit cannot be set for them yet: the brand's square corners (as on the site), sheets that
// scroll and stay above the keyboard, lists with reachable search and actions, wide layouts, and the error boundary.
import { typingFor } from '@almash/kit/native-app/typing';
import { Children, createContext, isValidElement, useCallback, useContext, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type FlatListInstance, type FlatListProps, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance, type ScrollViewProps, type TextInputProps, type ViewProps, type ViewStyle } from 'react-native';
import { fit } from '@almash/kit/select/match';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PullAction } from '@almash/kit/native-app/pull-actions';
import { useBarActs, useBarSearch, useBarTitle, type BarSearch } from '@almash/kit/native-app/bar';
import { tabTitle } from '@almash/kit/native-app/bar-map';
import { BarTop, HeadCtx, useBarScroll } from '@almash/kit/src/native-app/rn/bar-head.ts';
import { BarTitle } from '@almash/kit/src/native-app/rn/bar-title.tsx';
import { contentMax, widthClass } from '@almash/kit/native-app/layout';
import { useTheme } from '@almash/kit/native-app/theme';
import * as Kit from '@almash/kit/native-app/ui';
import { voice } from '@almash/kit/native-app/voice-slot';
import { placeOf } from './bar-map';
import { PageScroll } from './page-scroll';
import { ToTop } from './to-top';
import { nice } from './words';
import { HIT, space, type } from './theme';
import { Icon } from './Icon';
import type { IconName } from './icon-paths';

export { useTheme } from '@almash/kit/native-app/theme';
export { Done } from '@almash/kit/native-app/Done';
export { FormVoice } from '@almash/kit/native-app/voice-slot';
export { Skeleton, Empty, Reveal, Reveal as Enter, Pressy, success } from '@almash/kit/native-app/ui';
const { Pressy } = Kit;
/** The kit's text parts, with calendar days written the way a person reads them (src/words.ts). */
const say = (x: ReactNode): ReactNode => (typeof x === 'string' ? nice(x) : Array.isArray(x) ? x.map(say) : x);
const plain = (x: ReactNode): string => (Array.isArray(x) ? x.map(plain).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : '');
/** The name of the page. The bar at the top shows it too: on a tab as its large title, and then it is not said twice; on a page opened over the tabs once this one has scrolled away. */
export function H1({ children }: { children: ReactNode }) {
  const head = useContext(HeadCtx), text = nice(plain(children)), inBar = !!head?.tab && tabTitle('', text).said;
  useBarTitle(head?.tab && !inBar ? null : text, true);
  return inBar ? null : <Kit.H1>{say(children)}</Kit.H1>;
}
export const H2 = (p: { children: ReactNode }) => <Kit.H2>{say(p.children)}</Kit.H2>;
/** `exact`: an agreement or another legal text is shown letter for letter, as it is signed. */
/** A bold line on its own: it takes the theme's text colour (a bare <Text> is black in dark mode too). */
export function Strong({ children }: { children: ReactNode }) { const { c } = useTheme(); return <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{say(children)}</Text>; }
export const P = (p: { children: ReactNode; quiet?: boolean; exact?: boolean }) => <Kit.P quiet={p.quiet}>{p.exact ? p.children : say(p.children)}</Kit.P>;
export const Note = (p: { kind: 'ok' | 'warn' | 'bad'; children: ReactNode }) => <Kit.Note kind={p.kind}>{say(p.children)}</Kit.Note>;
const capital = (v: ReactNode) => { const s = nice(plain(v)); return s.charAt(0).toUpperCase() + s.slice(1); };
/** A status word, filled as on the site (features/portal/ui.tsx): gold waits, black is good, red needs a person, grey is only said. */
export function Badge({ children, kind = 'accent' }: { children: ReactNode; kind?: 'plain' | 'accent' | 'ok' | 'warn' | 'bad' }) {
  const { c } = useTheme();
  const [bg, fg] = kind === 'accent' ? [c.accent, '#0A0A0A'] : kind === 'ok' ? [c.text, c.bg] : kind === 'plain' ? [c.surface, c.text] : [c.bad, c.onInk];
  return <View style={{ alignSelf: 'flex-start', paddingHorizontal: space.s, paddingVertical: 3, backgroundColor: bg }}><Text style={{ color: fg, fontSize: type.small, fontWeight: '600' }}>{capital(children)}</Text></View>;
}
export { Icon };

/** The space a screen has: the side tab bar from an open foldable (600 points) up, two columns
 *  when it is that tall too. The phone's side bar (iPhone Duo, 84 points) is not space for content. */
export function useWide() {
  const { width: full, height } = useWindowDimensions(); const { left, right } = useSafeAreaInsets();
  const width = full - left - right;
  const cls = widthClass(width);
  const wide = width >= 600;
  return { width, wide, columns: wide && height >= 600 ? 2 : 1, max: contentMax(cls) };
}
/** Keeps a screen clear of what the phone draws at its sides: the side bar of a folded or open iPhone Duo, the camera of a phone on its side. */
export function Sides({ children, left: useLeft = true }: { children: ReactNode; /** False beside the side tab bar, which covers the left edge itself. */ left?: boolean }) {
  const { c } = useTheme(); const { left, right } = useSafeAreaInsets();
  return <View style={{ flex: 1, backgroundColor: c.bg, paddingLeft: useLeft ? left : 0, paddingRight: right }}>{children}</View>;
}

/** Folding, turning or sharing the screen changes the width, and so how long a page is: it stays on the same part, not on the same number of points. */
export function useKeepPlace(scrollTo: (y: number) => void) {
  const at = useRef({ share: 0, width: 0, height: 0 });
  return {
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize } = e.nativeEvent;
      // a scroll that the new width itself causes is not the person's
      if (contentSize.height > 0 && Math.abs(contentSize.width - at.current.width) < 1) at.current.share = contentOffset.y / contentSize.height;
    },
    onContentSizeChange: (width: number, height: number) => {
      const was = at.current; at.current = { share: was.share, width, height };
      if (was.width && Math.abs(was.width - width) >= 1 && was.share > 0) scrollTo(was.share * height);
    }
  };
}

/** The same for a list, which learns how tall its rows are only as they show: it holds on to the row, and the card in it, at the top of the screen. */
type Place = { y: number; height: number };
const RowPlace = createContext<(index: number, place: Place) => void>(() => {});
const CardPlace = createContext<(card: string, place: Place) => void>(() => {});
type CellProps = ViewProps & { index: number };
function Cell({ index, onLayout, children, style }: CellProps) {
  const tell = useContext(RowPlace); const at = useRef<{ row: Place | null; cards: Map<string, Place> }>({ row: null, cards: new Map() });
  // a row is known by its cards when it has any: side by side they start at the same height, one under the other they do not
  const say = () => { const { row, cards } = at.current; if (!row) return; tell(index, row); for (const [k, p] of cards) tell(index + Number(k) / 100, { y: row.y + p.y, height: p.height }); };
  return <View style={style} onLayout={(e) => { onLayout?.(e); at.current.row = e.nativeEvent.layout; say(); }}><CardPlace.Provider value={(k, p) => { at.current.cards.set(k, p); say(); }}>{children}</CardPlace.Provider></View>;
}
const HEAD = -1;
function useKeepRow(scrollTo: (y: number) => void) {
  const at = useRef({ rows: new Map<number, Place>(), top: HEAD, share: 0, width: 0, until: 0 });
  const hold = () => { const s = at.current, row = s.rows.get(s.top); if (row && Date.now() < s.until) scrollTo(row.y + s.share * row.height); };
  return {
    row: (index: number, place: Place) => { at.current.rows.set(index, place); if (index === at.current.top) hold(); },
    list: {
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const s = at.current, y = e.nativeEvent.contentOffset.y;
        if (Date.now() < s.until || Math.abs(e.nativeEvent.contentSize.width - s.width) >= 1) return; // moved by the new width, not by the person
        // the last that fits is the closest: a row is told before its cards
        for (const [i, r] of s.rows) if (y >= r.y && y < r.y + r.height + space.l) { s.top = i; s.share = Math.min(1, (y - r.y) / r.height); }
      },
      onContentSizeChange: (width: number) => { const s = at.current; if (s.width && Math.abs(s.width - width) >= 1 && (s.top !== HEAD || s.share > 0)) s.until = Date.now() + 800; s.width = width; hold(); },
      onScrollBeginDrag: () => { at.current.until = 0; }
    }
  };
}

/** Content centred on wide screens, never stretched across a tablet. */
const capped = (max: number | undefined) => (max ? ({ width: '100%', maxWidth: max, alignSelf: 'center' } as const) : null);

export function Button({ title, label = title, onPress, kind = 'primary', busy = false, disabled = false, icon }: { title: string; label?: string; onPress: () => void | Promise<unknown>; kind?: 'primary' | 'accent' | 'quiet'; busy?: boolean; disabled?: boolean; icon?: IconName }) {
  const { c } = useTheme();
  const bg = kind === 'primary' ? c.ink : kind === 'accent' ? c.accent : c.card;
  const fg = kind === 'primary' ? c.onInk : kind === 'accent' ? '#0A0A0A' : c.text;
  return (
    <Pressy onPress={onPress} disabled={disabled || busy} label={label}>
      <View style={[s.btn, { backgroundColor: bg, borderColor: kind === 'quiet' ? c.text : bg, opacity: disabled ? 0.5 : 1 }]}>
        {busy ? <ActivityIndicator color={fg} /> : <>{icon ? <Icon name={icon} size={18} color={fg} /> : null}<Text style={[s.btnText, { color: fg }]}>{title}</Text></>}
      </View>
    </Pressy>
  );
}

export function Field({ label, error, style, ...p }: TextInputProps & { label: string; error?: string }) {
  const { c } = useTheme(), amount = Kit.useAmount(p), Speak = p.multiline && p.onChangeText && p.editable !== false ? voice.parts?.Speak : undefined;
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{label}</Text>
      <TextInput placeholderTextColor={c.text2} accessibilityLabel={label} {...typingFor(label)} {...p} {...amount} style={[s.input, { color: c.text, borderColor: error ? c.bad : c.line, backgroundColor: c.card }, p.multiline ? { minHeight: 96, textAlignVertical: 'top' } : null, style]} />
      {Speak ? <Speak value={p.value ?? ''} onText={p.onChangeText!} max={p.maxLength} /> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: c.bad, fontSize: type.small }}>{error}</Text> : null}
    </View>
  );
}

/** The space over the first thing on a page: the bar gives most of it already. */
const useTopSpace = () => (useContext(HeadCtx) ? space.xs : space.l);
/**
 * The scroll view of a page, and the only one that a page draws itself: it tells the bar at the top how far the page is, starts
 * with a tab's large title, and on an iPhone runs on under the system's bar. `inner` is the look of what is in it.
 */
export function PageScrollView({ box, inner, children, onScroll, ...p }: Omit<ScrollViewProps, 'ref'> & { box: RefObject<ScrollViewInstance | null>; inner: ViewStyle }) {
  const { c } = useTheme(); const { under, onY } = useBarScroll(); const top = useTopSpace(), first = useRef<number | null>(null);
  const view = (
    <ScrollView keyboardShouldPersistTaps="handled" ref={box} {...p} scrollToOverflowEnabled={under} onScroll={(e) => { first.current ??= e.nativeEvent.contentOffset.y; onY(e.nativeEvent.contentOffset.y); onScroll?.(e); }} scrollEventThrottle={16} contentInsetAdjustmentBehavior={under ? 'automatic' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <BarTitle /><View style={[inner, inner.padding ? { paddingTop: top } : null]}>{children}</View>
    </ScrollView>);
  return <>{under ? <PageScroll>{view}</PageScroll> : view}<ToTop first={first} under={under} go={(y, animated) => box.current?.scrollTo({ y, animated })} /></>;
}

/** A screen of content. It scrolls, keeps the field being typed in above the keyboard, and is centred on wide screens. */
/** What the bar at the foot of a page asks for: the price, the dates chosen, and a button that goes to the form. */
export type AskBar = { title: string; sub: string; label: string };
const Spot = createContext<(y: number) => void>(() => {});
const ToSpot = createContext<() => void>(() => {});
/** Brings the marked form to the top of the screen. */
export const useToForm = () => useContext(ToSpot);
/** Marks where the form of the page starts. It must be a direct child of the Screen. */
export function AskSpot({ children }: { children: ReactNode }) {
  const mark = useContext(Spot);
  return <View onLayout={(e) => mark(e.nativeEvent.layout.y)} style={{ gap: space.m }}>{children}</View>;
}
export function Screen({ children, scroll = true, pad = true, onRefresh, ask }: { children: ReactNode; scroll?: boolean; pad?: boolean; onRefresh?: () => unknown; ask?: AskBar }) {
  const { c } = useTheme();
  const { max } = useWide();
  const [busy, refresh] = useRefresh(onRefresh);
  const box = useRef<ScrollViewInstance>(null); const keep = useKeepPlace((y) => box.current?.scrollTo({ y, animated: false }));
  const [spot, setSpot] = useState(0), [near, setNear] = useState(false);
  const top = useTopSpace(), covered = useContext(BarTop);
  const inner = { padding: pad ? space.l : 0, gap: space.m };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, inner, { paddingTop: pad ? top : 0 }]}>{children}</View>;
  const page = (
    <PageScrollView box={box} inner={{ ...inner, paddingBottom: space.xxl }} {...keep} onScroll={(e) => { keep.onScroll(e); if (ask) setNear(e.nativeEvent.contentOffset.y + e.nativeEvent.layoutMeasurement.height * 0.7 > spot); }} contentContainerStyle={capped(max)} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive"
      refreshControl={onRefresh ? <RefreshControl refreshing={busy} onRefresh={refresh} tintColor={c.text2} /> : undefined}>{children}</PageScrollView>
  );
  if (!ask) return page;
  const toForm = () => box.current?.scrollTo({ y: Math.max(0, spot - space.m - covered), animated: true });
  return (
    <Spot.Provider value={setSpot}><ToSpot.Provider value={toForm}>
      <View style={{ flex: 1 }}>{page}
        {near ? null : (
          <View testID="ask-bar" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.card }}>
            <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{nice(ask.title)}</Text><Text numberOfLines={1} style={{ color: c.text2, fontSize: type.small }}>{nice(ask.sub)}</Text></View>
            <Button kind="accent" title={ask.label} onPress={toForm} />
          </View>)}
      </View>
    </ToSpot.Provider></Spot.Provider>
  );
}
function useRefresh(fn?: () => unknown): [boolean, () => void] {
  const [busy, setBusy] = useState(false);
  const run = useCallback(() => { if (!fn) return; setBusy(true); Promise.resolve(fn()).catch(() => {}).finally(() => setBusy(false)); }, [fn]);
  return [busy, run];
}

export function Card({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  const { c } = useTheme();
  const body = <View style={[s.card, { backgroundColor: c.card, borderColor: c.line }]}>{children}</View>;
  return onPress ? <Pressy onPress={onPress}>{body}</Pressy> : body;
}

/** A row in a list: title, optional detail and trailing words. A row that opens something shows an arrow. */
export function Row({ title, detail, trailing, icon, image, below, onPress }: { title: string; detail?: string; trailing?: string; icon?: IconName; image?: string; below?: ReactNode; onPress?: () => void }) {
  const { c } = useTheme();
  const body = (
    <View style={[s.row, { borderColor: c.line }]}>
      {icon ? <Icon name={icon} color={c.accentInk} /> : null}
      <Thumb uri={image} alt={title} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{nice(title)}</Text>
        {detail ? <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 18 }}>{nice(detail)}</Text> : null}
        {below ? <View style={{ paddingTop: space.xs }}>{below}</View> : null}
      </View>
      {trailing ? <Text style={{ color: c.text2, fontSize: type.small, maxWidth: '40%', textAlign: 'right' }}>{nice(trailing)}</Text> : null}
      {onPress ? <Icon name="next" size={18} color={c.text2} /> : null}
    </View>
  );
  return onPress ? <Pressy onPress={onPress} role="link" label={title}>{body}</Pressy> : body;
}

/** A photo that stands on another website is asked for as BOOOK, so that website can tell who shows it. */
export const photoSource = (uri: string) => ({ uri, headers: { Referer: 'https://boook.ca/' } });
/** The small square photo of a list row; nothing when the row has none. */
export function Thumb({ uri, alt }: { uri?: string; alt: string }) {
  return uri ? <View style={{ width: 56 }}><Photo uri={uri} alt={alt} ratio={1} /></View> : null;
}
/** A remote photo: the sand colour while it loads, and words when it could not (`onGone` hears it too). `alt` is required. */
export function Photo({ uri, alt, ratio = 4 / 3, onGone }: { uri: string | null; alt: string; ratio?: number; onGone?: () => void }) {
  const { c } = useTheme();
  const [bad, setBad] = useState<string | null>(null);
  return (
    <View style={{ aspectRatio: ratio, backgroundColor: c.surface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {uri && bad !== uri ? <Image alt={alt} source={photoSource(uri)} accessibilityLabel={alt} onError={() => { setBad(uri); onGone?.(); }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : <><Icon name="building" size={32} color={c.text2} /><Text style={{ color: c.text2, fontSize: type.small, padding: space.s, textAlign: 'center' }}>{uri ? 'Photo not loaded' : 'Photo coming soon'}</Text></>}
    </View>
  );
}

/** A bottom sheet for forms, pickers and confirmations. Long forms scroll, the keyboard never covers them, and it opens in landscape too. */
export function Sheet({ open, onClose, title, subtitle, children }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode }) {
  const { c } = useTheme();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { wide } = useWide();
  const { height } = useWindowDimensions();
  const inside = useRef<ScrollViewInstance>(null);
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']} statusBarTranslucent>
      {/* paddingTop: with the keyboard up a tall sheet fills the room above it, and its title stays under the clock */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingTop: top, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center', ...(wide ? { paddingLeft: left, paddingRight: right } : null) }}>
        <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]} onPress={onClose} />
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: wide ? 560 : undefined, maxHeight: height * 0.88, flexShrink: 1, backgroundColor: c.bg, ...(wide ? null : { paddingLeft: left, paddingRight: right }) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.l, paddingRight: space.s, paddingVertical: space.s, gap: space.m, borderBottomWidth: 1, borderBottomColor: c.line }}>
            <View style={{ flex: 1 }}><H2>{title}</H2>{subtitle ? <Text style={{ color: c.text2, fontSize: type.small }}>{subtitle}</Text> : null}</View>
            <Pressy onPress={onClose} label="Close"><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color={c.text2} /></View></Pressy>
          </View>
          <ScrollView ref={inside} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: space.l, paddingBottom: space.l + bottom, gap: space.m }}><ToSpot.Provider value={() => inside.current?.scrollTo({ y: 0, animated: true })}>{children}</ToSpot.Provider></ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** One choice from a list. A few choices are chips; more than ten open in a sheet with a find box (there are 414 cities). */
export function Choose<T extends string>({ value, options, onChange, label }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void; label: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  if (options.length <= 10) return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{options.map(([v, l]) => (
      <Pressable key={v} accessibilityRole="button" accessibilityLabel={l} accessibilityState={{ selected: v === value }} onPress={() => onChange(v)} style={[s.chip, { borderColor: v === value ? c.ink : c.line, backgroundColor: v === value ? c.ink : c.card }]}>
        <Text style={{ color: v === value ? c.onInk : c.text, fontSize: 15, fontWeight: '600', flexShrink: 1 }}>{nice(l)}</Text>
      </Pressable>))}</View>
  );
  const now = options.find(([v]) => v === value)?.[1], fits = fit(options, q, ([, l]) => l);
  const close = () => { setOpen(false); setQ(''); };
  return (<>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${now ?? 'choose'}`} onPress={() => setOpen(true)} style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: space.s, borderColor: c.line, backgroundColor: c.card }]}>
      <Text style={{ flex: 1, color: now ? c.text : c.text2, fontSize: type.input }}>{now ? nice(now) : 'Choose'}</Text><Icon name="next" size={18} color={c.text2} />
    </Pressable>
    <Sheet open={open} onClose={close} title={label}>
      <Field label="Find" value={q} onChangeText={setQ} autoCorrect={false} />
      {fits.slice(0, 60).map(([v, l]) => <Row key={v} title={l} trailing={v === value ? 'Chosen' : undefined} onPress={() => { onChange(v); close(); }} />)}
      {fits.length ? null : <P quiet>Nothing matches. Try fewer letters.</P>}
    </Sheet>
  </>);
}

type ListProps<T> = Pick<FlatListProps<T>, 'contentContainerStyle' | 'ListEmptyComponent' | 'ListFooterComponent'> & {
  data: readonly T[]; keyExtractor: (item: T, index: number) => string; renderItem: (x: { item: T; index: number }) => ReactNode; header?: ReactNode; /** more of the header, under the search */ under?: ReactNode; actions?: PullAction[]; onAction?: (id: string) => void; onRefresh: () => unknown;
  /** the search under the title */ search?: BarSearch; /** the button that is on now (a filter) */ on?: string;
  columns?: number; /** Up to 960 points on a tablet although the list itself is one column. */ roomy?: boolean };
/**
 * A list that pulls to refresh, with its search under the title and its actions in the bar at the top (bar-map.ts), so nobody
 * has to know a hidden gesture. A list that may show two cards side by side passes `columns`: its cards stand in pairs, and a pair turns from
 * one under the other to side by side when the phone is opened, so the list and what was typed in it stay as they were.
 */
export function PullActionsList<T>({ header, under: more, actions = [], onAction, onRefresh, search, on, columns, roomy = false, renderItem, keyExtractor, contentContainerStyle, data, ListEmptyComponent, ListFooterComponent }: ListProps<T>) {
  const { c } = useTheme();
  const { max } = useWide();
  const top = useTopSpace();
  const [busy, refresh] = useRefresh(onRefresh);
  const box = useRef<FlatListInstance>(null); const { row, list } = useKeepRow((y) => box.current?.scrollToOffset({ offset: y, animated: false }));
  const per = columns === undefined ? 1 : 2, side = (columns ?? 1) > 1 && data.length > 1 /* one card alone takes the whole width */, rows: T[][] = [];
  for (let i = 0; i < data.length; i += per) rows.push(data.slice(i, i + per));
  const { under, onY } = useBarScroll(), first = useRef<number | null>(null);
  // a tab starts with its large title and the search under it; an opened page says its own title first
  const inTab = !!useContext(HeadCtx)?.tab, find = <View style={{ marginHorizontal: -space.l, marginTop: inTab ? 0 : space.s }}><BarTitle /></View>;
  useBarSearch(search ?? null);
  useBarActs(actions.map((a) => ({ key: placeOf(a.id), item: { label: a.label, on: on === a.id, onPress: () => onAction?.(a.id) } })));
  return (<RowPlace.Provider value={row}><ToTop first={first} under={under} go={(y, animated) => box.current?.scrollToOffset({ offset: y, animated })} />
    <FlatList<T[]> keyboardShouldPersistTaps="handled" ref={box} {...list} scrollToOverflowEnabled={under} onScroll={(e) => { first.current ??= e.nativeEvent.contentOffset.y; onY(e.nativeEvent.contentOffset.y); list.onScroll(e); }} CellRendererComponent={Cell} scrollEventThrottle={16} {...(under ? { contentInsetAdjustmentBehavior: 'automatic' as const, renderScrollComponent: marked } : null)} data={rows} keyExtractor={(r, i) => keyExtractor(r[0]!, i * per)} style={{ flex: 1, backgroundColor: c.bg }}
      renderItem={({ item, index }) => <Pair side={side}>{item.map((x, k) => <View key={keyExtractor(x, index * per + k)} style={part(side)}>{renderItem({ item: x, index: index * per + k })}</View>)}{side && item.length === 1 ? <View key="none" style={part(side)} /> : null}</Pair>}
      contentContainerStyle={[{ padding: space.l, gap: space.m, paddingBottom: space.xxl }, contentContainerStyle, { paddingTop: top }, capped(max && (side || roomy) ? Math.max(max, 960) : max)]}
      automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive"
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} tintColor={c.text2} />}
      ListHeaderComponent={<View onLayout={(e) => row(HEAD, { y: 0, height: e.nativeEvent.layout.height })}>{inTab ? find : null}<View style={{ gap: space.m }}>{header}</View>{inTab ? null : find}{more ? <View style={{ gap: space.m, marginTop: space.m }}>{more}</View> : null}</View>} ListEmptyComponent={ListEmptyComponent} ListFooterComponent={ListFooterComponent} />
  </RowPlace.Provider>);
}
/** The iPhone's bar follows this one. The list gives its rows and its ref to the scroll view inside. */
const marked = (q: ScrollViewProps) => <Marked {...q} />;
const Marked = (q: ScrollViewProps) => <PageScroll><ScrollView keyboardShouldPersistTaps="handled" {...q} /></PageScroll>;
/** The width of a card in a Pair. A width, never `flex: 1` that comes and goes: when a Duo is unfolded, iOS keeps the old width of such a card and the
 * second one runs off the screen. */
export const part = (side: boolean) => ({ width: side ? '48.5%' : '100%' }) as const;
/** Two cards, side by side or one under the other. The cards keep their place in the tree, so a form in one keeps its words. */
export function Pair({ side, children }: { side: boolean; children: ReactNode }) { return <View style={{ flexDirection: side ? 'row' : 'column', justifyContent: 'space-between', rowGap: space.m }}>{children}</View>; }

/** Cards in two columns on wide screens, one under the other on a phone. Every card stays the same card when that changes
 *  (a card that moved to another column would start again, empty): in two columns each stands at the height of those above it. */
export function Columns({ children }: { children: ReactNode }) {
  const { columns } = useWide(); const cards = Children.toArray(children), two = columns > 1 && cards.length > 1; // one card alone takes the whole width
  const [tall, setTall] = useState<Record<string, number>>({}); const tell = useContext(CardPlace);
  const keys = cards.map((x, i) => String((isValidElement(x) ? x.key : null) ?? i));
  const measured = two && keys.every((k) => tall[k] !== undefined), end = [0, 0];
  const tops = keys.map((k, i) => { const col = i % 2, top = end[col]!; end[col] = top + (tall[k] ?? 0) + space.m; return top; });
  return (
    <View style={two ? { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.m, alignItems: 'flex-start', height: measured ? Math.max(...end) - space.m : undefined } : { gap: space.m }}>
      {cards.map((x, i) => (
        <View key={keys[i]} onLayout={(e) => { const h = e.nativeEvent.layout.height, k = keys[i]!; tell(String(i + 1), e.nativeEvent.layout); setTall((t) => (Math.abs((t[k] ?? -1) - h) < 0.5 ? t : { ...t, [k]: h })); }}
          style={two ? { width: '50%', paddingLeft: i % 2 ? space.m / 2 : 0, paddingRight: i % 2 ? 0 : space.m / 2, ...(measured ? { position: 'absolute', top: tops[i], left: i % 2 ? '50%' : 0 } : null) } : undefined}>{x}</View>))}
    </View>
  );
}

const s = StyleSheet.create({
  btn: { minHeight: HIT + 4, flexDirection: 'row', gap: space.s, paddingHorizontal: space.l, paddingVertical: space.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: type.body, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  input: { minHeight: HIT + 4, fontSize: type.input, paddingHorizontal: space.m, paddingVertical: space.s, borderWidth: 1 },
  card: { borderWidth: 1, padding: space.l, gap: space.m },
  chip: { minHeight: HIT, minWidth: HIT, maxWidth: '100%', paddingVertical: space.s, flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT, paddingVertical: space.m, borderBottomWidth: StyleSheet.hairlineWidth }
});
