// The app's shared parts. Colours, motion, type and most components are the kit's (@almash/kit/native-app); the ones
// below are BOOOK's own because the kit cannot be set for them yet: the brand's square corners (as on the site), sheets that
// scroll and stay above the keyboard, lists with reachable search and actions, wide layouts, and the error boundary.
import { Component, useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type FlatListProps, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PullAction } from '@almash/kit/native-app/pull-actions';
import { contentMax, widthClass } from '@almash/kit/native-app/layout';
import { useTheme } from '@almash/kit/native-app/theme';
import * as Kit from '@almash/kit/native-app/ui';
import { matchesWords, nice } from './words';
import { HIT, space, type } from './theme';
import { Icon } from './Icon';
import type { IconName } from './icon-paths';
import { reportError } from './report';

export { useTheme } from '@almash/kit/native-app/theme';
export { Skeleton, Empty, Reveal, Reveal as Enter, Pressy, success } from '@almash/kit/native-app/ui';
const { Pressy } = Kit;
/** The kit's text parts, with calendar days written the way a person reads them (src/words.ts). */
const say = (x: ReactNode): ReactNode => (typeof x === 'string' ? nice(x) : Array.isArray(x) ? x.map(say) : x);
export const H1 = (p: { children: ReactNode }) => <Kit.H1>{say(p.children)}</Kit.H1>;
export const H2 = (p: { children: ReactNode }) => <Kit.H2>{say(p.children)}</Kit.H2>;
/** `exact`: an agreement or another legal text is shown letter for letter, as it is signed. */
/** A bold line on its own: it takes the theme's text colour (a bare <Text> is black in dark mode too). */
export function Strong({ children }: { children: ReactNode }) { const { c } = useTheme(); return <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{say(children)}</Text>; }
export const P = (p: { children: ReactNode; quiet?: boolean; exact?: boolean }) => <Kit.P quiet={p.quiet}>{p.exact ? p.children : say(p.children)}</Kit.P>;
export const Note = (p: { kind: 'ok' | 'warn' | 'bad'; children: ReactNode }) => <Kit.Note kind={p.kind}>{say(p.children)}</Kit.Note>;
export const Badge = (p: { children: ReactNode; kind?: 'accent' | 'ok' | 'warn' | 'bad' }) => <Kit.Badge kind={p.kind}>{say(p.children)}</Kit.Badge>;
export { Icon };

/** The space a screen has: the side tab bar from an open foldable (600 points) up, two columns
 *  when it is that tall too: turning a phone never moves a half filled form into another column, which would empty it. */
export function useWide() {
  const { width, height } = useWindowDimensions();
  const cls = widthClass(width);
  const wide = width >= 600;
  return { width, wide, columns: wide && height >= 600 ? 2 : 1, max: contentMax(cls) };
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
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{label}</Text>
      <TextInput placeholderTextColor={c.text2} accessibilityLabel={label} {...p} style={[s.input, { color: c.text, borderColor: error ? c.bad : c.line, backgroundColor: c.card }, p.multiline ? { minHeight: 96, textAlignVertical: 'top' } : null, style]} />
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: c.bad, fontSize: type.small }}>{error}</Text> : null}
    </View>
  );
}

/** A screen of content. It scrolls, keeps the field being typed in above the keyboard, and is centred on wide screens. */
export function Screen({ children, scroll = true, pad = true, onRefresh }: { children: ReactNode; scroll?: boolean; pad?: boolean; onRefresh?: () => unknown }) {
  const { c } = useTheme();
  const { max } = useWide();
  const [busy, refresh] = useRefresh(onRefresh);
  const inner = { padding: pad ? space.l : 0, gap: space.m };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, inner]}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[inner, { paddingBottom: space.xxl }, capped(max)]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive"
      refreshControl={onRefresh ? <RefreshControl refreshing={busy} onRefresh={refresh} tintColor={c.text2} /> : undefined}>{children}</ScrollView>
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
export function Row({ title, detail, trailing, icon, below, onPress }: { title: string; detail?: string; trailing?: string; icon?: IconName; below?: ReactNode; onPress?: () => void }) {
  const { c } = useTheme();
  const body = (
    <View style={[s.row, { borderColor: c.line }]}>
      {icon ? <Icon name={icon} color={c.accentInk} /> : null}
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

/** A remote photo: the sand colour while it loads, and words when it could not. `alt` is required. */
export function Photo({ uri, alt, ratio = 4 / 3 }: { uri: string | null; alt: string; ratio?: number }) {
  const { c } = useTheme();
  const [bad, setBad] = useState<string | null>(null);
  return (
    <View style={{ aspectRatio: ratio, backgroundColor: c.surface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {uri && bad !== uri ? <Image alt={alt} source={{ uri }} accessibilityLabel={alt} onError={() => setBad(uri)} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : <><Icon name="building" size={32} color={c.text2} /><Text style={{ color: c.text2, fontSize: type.small, padding: space.s, textAlign: 'center' }}>{uri ? 'Photo not loaded' : 'Photo coming soon'}</Text></>}
    </View>
  );
}

/** A bottom sheet for forms, pickers and confirmations. Long forms scroll, the keyboard never covers them, and it opens in landscape too. */
export function Sheet({ open, onClose, title, subtitle, children }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode }) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { wide } = useWide();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]} onPress={onClose} />
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: wide ? 560 : undefined, maxHeight: height * 0.88, flexShrink: 1, backgroundColor: c.bg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.l, paddingRight: space.s, paddingVertical: space.s, gap: space.m, borderBottomWidth: 1, borderBottomColor: c.line }}>
            <View style={{ flex: 1 }}><H2>{title}</H2>{subtitle ? <Text style={{ color: c.text2, fontSize: type.small }}>{subtitle}</Text> : null}</View>
            <Pressy onPress={onClose} label="Close"><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color={c.text2} /></View></Pressy>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: space.l, paddingBottom: space.l + bottom, gap: space.m }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Small buttons in one line that scrolls sideways: search and a list's own actions, or a few choices. */
export function Bar({ items }: { items: Array<{ id: string; label: string; icon?: IconName; on?: boolean; press: () => void }> }) {
  const { c } = useTheme();
  if (!items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -space.l, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
      {items.map((x) => (
        <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={x.label} accessibilityState={{ selected: !!x.on }} onPress={x.press} style={[s.chip, { borderColor: x.on ? c.ink : c.line, backgroundColor: x.on ? c.ink : c.card }]}>
          {x.icon ? <Icon name={x.icon} size={17} color={x.on ? c.onInk : c.text} /> : null}
          <Text style={{ color: x.on ? c.onInk : c.text, fontSize: 15, fontWeight: '600' }}>{x.label}</Text>
        </Pressable>))}
    </ScrollView>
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
  const now = options.find(([v]) => v === value)?.[1];
  const close = () => { setOpen(false); setQ(''); };
  return (<>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${now ?? 'choose'}`} onPress={() => setOpen(true)} style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: space.s, borderColor: c.line, backgroundColor: c.card }]}>
      <Text style={{ flex: 1, color: now ? c.text : c.text2, fontSize: type.input }}>{now ? nice(now) : 'Choose'}</Text><Icon name="next" size={18} color={c.text2} />
    </Pressable>
    <Sheet open={open} onClose={close} title={label}>
      <Field label="Find" value={q} onChangeText={setQ} autoCorrect={false} />
      {options.filter(([, l]) => matchesWords(l, q)).slice(0, 60).map(([v, l]) => <Row key={v} title={l} trailing={v === value ? 'Chosen' : undefined} onPress={() => { onChange(v); close(); }} />)}
      {options.some(([, l]) => matchesWords(l, q)) ? null : <P quiet>Nothing matches. Try fewer letters.</P>}
    </Sheet>
  </>);
}

type ListProps<T> = Omit<FlatListProps<T>, 'onRefresh' | 'refreshing' | 'ListHeaderComponent' | 'numColumns'> & { header?: ReactNode; actions?: PullAction[]; onAction?: (id: string) => void; onRefresh: () => unknown; hasSearch?: boolean; onSearch?: () => void; columns?: number; /** Up to 960 points on a tablet although the list itself is one column. */ roomy?: boolean };
/**
 * A list that pulls to refresh, with its search and actions as buttons under the heading, so nobody has to know a hidden
 * gesture. `columns` puts cards side by side on wide screens.
 */
export function PullActionsList<T>({ header, actions = [], onAction, onRefresh, hasSearch, onSearch, columns = 1, roomy = false, renderItem, contentContainerStyle, data, ...p }: ListProps<T>) {
  const { c } = useTheme();
  const { max } = useWide();
  const [busy, refresh] = useRefresh(onRefresh);
  const bar = [...(hasSearch ? [{ id: 'search', label: 'Search', icon: 'search' as IconName, press: () => onSearch?.() }] : []), ...actions.filter((a) => !(hasSearch && a.id === 'search')).map((a) => ({ id: a.id, label: a.label, press: () => onAction?.(a.id) }))];
  return (
    <FlatList<T> {...p} data={data} key={`c${columns}`} numColumns={columns} columnWrapperStyle={columns > 1 ? { gap: space.m } : undefined} style={[{ flex: 1, backgroundColor: c.bg }, p.style]}
      renderItem={columns > 1 && renderItem ? (x) => <View style={{ flex: 1, maxWidth: `${100 / columns}%` }}>{renderItem(x)}</View> : renderItem}
      contentContainerStyle={[{ padding: space.l, gap: space.m, paddingBottom: space.xxl }, contentContainerStyle, capped(max && (columns > 1 || roomy) ? Math.max(max, 960) : max)]}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive"
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} tintColor={c.text2} />}
      ListHeaderComponent={<View style={{ gap: space.m }}>{header}<Bar items={bar} /></View>} />
  );
}

/** Splits cards into two columns on wide screens, one under the other on a phone. */
export function Columns({ children }: { children: ReactNode[] }) {
  const { columns } = useWide();
  if (columns === 1) return <View style={{ gap: space.m }}>{children}</View>;
  return <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>{[0, 1].map((k) => <View key={k} style={{ flex: 1, gap: space.m }}>{children.filter((_, i) => i % 2 === k)}</View>)}</View>;
}

/** Catches a fault while drawing: the rest of the app keeps working, the person gets a way on, and the fault is reported. */
export class Boundary extends Component<{ children: ReactNode; where: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { reportError(e, this.props.where); }
  render() { return this.state.failed ? <Failed again={() => this.setState({ failed: false })} /> : this.props.children; }
}
function Failed({ again }: { again: () => void }) {
  return <Screen><View style={{ gap: space.m, paddingTop: space.xxl }}><H1>This page hit a problem</H1><P>It is on our side and we have been told. Your account and your stay are not affected.</P><Button title="Try again" onPress={again} /></View></Screen>;
}

const s = StyleSheet.create({
  btn: { minHeight: HIT + 4, flexDirection: 'row', gap: space.s, paddingHorizontal: space.l, paddingVertical: space.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: type.body, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  input: { minHeight: HIT + 4, fontSize: type.input, paddingHorizontal: space.m, paddingVertical: space.s, borderWidth: 1 },
  card: { borderWidth: 1, padding: space.l, gap: space.m },
  chip: { minHeight: HIT, minWidth: HIT, maxWidth: '100%', paddingVertical: space.s, flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT, paddingVertical: space.m, borderBottomWidth: StyleSheet.hairlineWidth }
});
