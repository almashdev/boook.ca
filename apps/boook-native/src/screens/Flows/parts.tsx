import { torontoToday } from './logic';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image, PanResponder, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { holdPage } from '@almash/kit/native-app/hold-page';
import { useFresh } from '../../nav/fresh';
import { useStaysOpen } from '../../nav/stays-open';
import { openOutside } from '../../links';
import { nice } from '../../words';
import type { Answer } from '@almash/kit/native-app/api-core';
import { Button, Card, H2, Note, P, Pressy, Screen, Sheet, Skeleton, useTheme } from '../../ui';
import { HIT, radius, space, type } from '../../theme';
import type { Stroke } from '../../api-flows';
import { calendarDay, dayPickable, dayRange, monthGrid, monthTitle } from './logic';

/** Loads one answer and keeps it; `load()` runs it again (pull to refresh, Try again). */
export function useLoad<T>(fetcher: () => Promise<Answer<T>>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<{ text: string; code: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const key = deps.join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => { setLoading(true); const r = await fetcher(); if (r.ok) { setData(r.data); setError(null); } else setError({ text: r.error, code: r.code }); setLoading(false); }, [key]);
  useFresh(load);
  return { data, error, loading, load, set: setData };
}

/** Loading, offline and error states for a screen that has one answer to wait for. */
export function Loaded<T>({ s, children, lines = 5 }: { s: ReturnType<typeof useLoad<T>>; children: (d: T) => ReactNode; lines?: number }) {
  if (s.data) return <>{children(s.data)}</>;
  if (s.loading) return <Screen><Skeleton lines={1} /><Skeleton lines={lines} /></Screen>;
  return (
    <Screen>
      <H2>{s.error?.code === 'offline' ? 'You are offline' : 'This did not load'}</H2>
      <Note kind="bad">{s.error?.text ?? 'Something went wrong. Try again.'}</Note>
      <Button title="Try again" onPress={s.load} />
    </Screen>
  );
}

/** The site's callout: a gold bar (notes) or a red bar (problems) beside the words. */
/** A marked box: its words in `text`, boxes and buttons inside it as children. */
export function Callout({ kind = 'note', title, text, children }: { kind?: 'note' | 'bad'; title?: string; text?: string; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole={kind === 'bad' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ borderLeftWidth: 4, borderLeftColor: kind === 'bad' ? c.bad : c.accent, backgroundColor: c.card, padding: space.m, gap: space.xs }}>
      {title ? <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{title}</Text> : null}
      {text ? <Text style={{ color: c.text, fontSize: 15, lineHeight: 21 }}>{text}</Text> : null}
      {children}
    </View>
  );
}
export function Fact({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.l, paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <Text style={{ color: strong ? c.text : c.text2, fontSize: type.body, fontWeight: strong ? '700' : '400', flexShrink: 1 }}>{nice(k)}</Text>
      <Text style={{ color: c.text, fontSize: type.body, fontWeight: strong ? '700' : '600', textAlign: 'right', flexShrink: 1 }}>{nice(v)}</Text>
    </View>
  );
}
export function Section({ title, children }: { title: string; children: ReactNode }) { return <View style={{ gap: space.s }}><H2>{title}</H2>{children}</View>; }
export function Chips({ items }: { items: string[] }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{items.map((a) => <View key={a} style={{ borderWidth: 1, borderColor: c.line, paddingHorizontal: space.m, paddingVertical: space.s }}><Text style={{ color: c.text, fontSize: 14 }}>{a}</Text></View>)}</View>;
}
/** One of a few choices as a row of pills (a select on the site). */
export function Pills({ label, value, options, onChange }: { label: string; value: string; options: Array<{ value: string; label: string }>; onChange: (v: string) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text2, fontSize: type.small }}>{label}</Text>
      <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
        {options.map((o) => (
          <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: value === o.value }} onPress={() => onChange(o.value)} style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.l, borderRadius: radius.outer, borderWidth: 1, borderColor: value === o.value ? c.accent : c.line, backgroundColor: value === o.value ? c.surface : c.card }}>
            <Text style={{ color: c.text, fontSize: 15, fontWeight: value === o.value ? '700' : '500' }}>{o.label}</Text>
          </Pressable>))}
      </ScrollView>
    </View>
  );
}
export function Tick({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start', minHeight: HIT, paddingVertical: space.xs }}>
      <View style={{ width: 26, height: 26, borderWidth: 2, borderColor: on ? c.ink : c.text2, backgroundColor: on ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Text style={{ color: c.onInk, fontWeight: '700' }}>✓</Text> : null}</View>
      <Text style={{ flex: 1, color: c.text, fontSize: 15, lineHeight: 21 }}>{children}</Text>
    </Pressable>
  );
}
export function Lines({ lines }: { lines: string[] }) { return <>{lines.map((l, i) => <P key={i}>{l}</P>)}</>; }
export const linkOut = (url: string) => { openOutside(url); };

/** The shared line: Call and Text (nothing until the number is in settings), and WhatsApp while an Admin has it on. */
export function LineButtons({ phone, whatsapp }: { phone: string | null; whatsapp?: boolean }) {
  if (!phone) return null;
  const shown = phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');
  return (
    <View style={{ gap: space.s }}>
      <Button title={`Call ${shown}`} onPress={() => linkOut(`tel:${phone}`)} />
      <Button title="Text us" kind="quiet" onPress={() => linkOut(`sms:${phone}`)} />
      {whatsapp ? <Button title="WhatsApp" kind="quiet" onPress={() => linkOut(`https://wa.me/${phone.replace(/\D/g, '')}`)} /> : null}
    </View>
  );
}

/** A form in a sheet that scrolls and moves with the keyboard (the site's pop-up form). */
export const FormModal = Sheet;

/** One month of days with arrows to the next: the one calendar grid of the app. Taken days have a line through them; without `onDay` it is only to look at. */
export function MonthDays({ label, from, to = '', min, taken = [], onDay }: { label: string; from: string; to?: string; min?: string; taken?: Array<[string, string]>; onDay?: (d: string) => void }) {
  const { c } = useTheme();
  const start = from || min || torontoToday(), least = min ?? '0000-01-01';
  const [ym, setYm] = useState<[number, number]>([+start.slice(0, 4), +start.slice(5, 7) - 1]);
  const move = (d: number) => setYm(([y, m]) => { const n = m + d; return n < 0 ? [y - 1, 11] : n > 11 ? [y + 1, 0] : [y, n]; });
  const first = !!min && `${ym[0]}-${String(ym[1] + 1).padStart(2, '0')}` <= min.slice(0, 7);
  const arrow = (d: number, words: string, sign: string, off = false) => (off ? <View style={{ width: HIT, height: HIT }} /> : <Pressy onPress={() => move(d)} label={words}><Text style={{ color: c.ink, fontSize: 24, minWidth: HIT, minHeight: HIT, lineHeight: HIT, textAlign: 'center' }}>{sign}</Text></Pressy>);
  return (
    <View accessibilityLabel={label} style={{ width: '100%', maxWidth: 440, alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {arrow(-1, 'Previous month', '‹', first)}
        <Text accessibilityLiveRegion="polite" style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{monthTitle(ym[0], ym[1])}</Text>
        {arrow(1, 'Next month', '›')}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} style={{ width: '14.28%', textAlign: 'center', color: c.text2, fontSize: type.small }}>{d}</Text>)}
        {monthGrid(ym[0], ym[1]).map((d, i) => {
          if (!d) return <View key={i} style={{ width: '14.28%' }} />;
          const ok = dayPickable(d, least), gone = ok && !dayPickable(d, least, taken), edge = d === from || d === to, mid = !!from && !!to && d > from && d < to;
          const words = <View style={{ width: '100%', height: HIT, alignItems: 'center', justifyContent: 'center', backgroundColor: edge ? c.ink : mid ? c.surface : 'transparent' }}>
            <Text style={{ color: edge ? c.onInk : ok && !gone ? c.text : c.text2, opacity: ok ? 1 : 0.4, fontSize: 15, fontWeight: edge ? '700' : '400', textDecorationLine: gone ? 'line-through' : 'none' }}>{+d.slice(8)}</Text></View>;
          const name = `${calendarDay(d)}${gone ? ', taken' : ''}`;
          return onDay ? <Pressable key={i} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ disabled: !ok, selected: edge || mid }} disabled={!ok} onPress={() => onDay(d)} style={{ width: '14.28%' }}>{words}</Pressable>
            : <View key={i} accessible accessibilityLabel={name} style={{ width: '14.28%' }}>{words}</View>;
        })}
      </View>
      {taken.length ? <Text style={{ color: c.text2, fontSize: type.small, marginTop: space.xs }}>Days with a line through them are taken.</Text> : null}
    </View>
  );
}
/** The live calendar of something to rent: press the first day, then the last. `days`: whole days, so one day is enough. */
export function RangeDays({ label, from, to, taken, days = false, onChange }: { label: string; from: string; to: string; taken?: Array<[string, string]>; days?: boolean; onChange: (from: string, to: string) => void }) {
  return (
    <View style={{ gap: space.xs }}>
      <MonthDays label={label} from={from} to={to} min={torontoToday()} taken={taken} onDay={(d) => { if (!from || to || d <= from) onChange(d, ''); else onChange(from, d); }} />
      <P>{from && to ? `${dayRange(from, to)}.` : from ? `${dayRange(from, from)}. ${days ? 'For more days, press the last one.' : 'Now press your check-out day.'}` : days ? 'Press the day you want.' : 'Press your check-in day.'}</P>
    </View>
  );
}
/** A date field: shows the day and opens a month grid (taken nights are greyed out). */
export function DateField({ label, value, min, taken, onChange }: { label: string; value: string; min?: string; taken?: Array<[string, string]>; onChange: (d: string) => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <Text style={{ color: c.text2, fontSize: type.small }}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? calendarDay(value) : 'pick a date'}`} onPress={() => setOpen(true)} style={{ minHeight: HIT, justifyContent: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: space.m }}>
        <Text style={{ color: value ? c.text : c.text2, fontSize: 15 }}>{value ? calendarDay(value) : 'Pick a date'}</Text>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <MonthDays label={label} from={value} min={min} taken={taken} onDay={(d) => { onChange(d); setOpen(false); }} />
        <Button title="Close" kind="quiet" onPress={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}
/** How booking works, one numbered step under the other. */
export function StepList({ items }: { items: Array<[string, string]> }) {
  const { c } = useTheme();
  return <View style={{ gap: space.m }}>{items.map(([name, words], i) => <View key={name} style={{ flexDirection: 'row', gap: space.m }}><Text style={{ color: c.accentInk, fontSize: 20, fontWeight: '700', width: 22 }}>{i + 1}</Text><View style={{ flex: 1, gap: 2 }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{name}</Text><P quiet>{words}</P></View></View>)}</View>;
}
/** Hands the page's link to the phone's share sheet. */
export const ShareButton = ({ label, title, url }: { label: string; title: string; url: string }) => <Button kind="quiet" title={label} onPress={() => { Share.share({ message: `${title}: ${url}` }).catch(() => {}); }} />;

/** The signature a person drew, under the text they signed (site: DrawnSignature). On paper there is no drawing. */
export function DrawnSignature({ png, name, on }: { png: string | null | undefined; name: string | null; on: string | null }) {
  if (!png || !name) return null;
  return <View accessible accessibilityLabel={`Signature of ${name}`}><Image alt={`Signature of ${name}`} source={{ uri: png }} style={{ width: 300, height: 90 }} resizeMode="contain" /><P quiet>{`Signed by ${name}${on ? ` on ${on}` : ''}`}</P></View>;
}

/** Draw your signature with a finger or a pen. The strokes go to the server, which makes the PNG the database accepts. */
export function SignaturePad({ value, onChange, label = 'Draw your signature' }: { value: Stroke[]; onChange: (s: Stroke[]) => void; label?: string }) {
  const { c } = useTheme();
  const [size, setSize] = useState({ w: 300, h: 150 });
  const live = useRef<Stroke[]>(value);
  const box = useRef(size);
  // On an iPhone the page must stand still under a stroke, up, down or sideways (almash REQ-135).
  const pad = useRef<ComponentRef<typeof View>>(null), letGo = useRef<() => void>(() => undefined);
  useStaysOpen();
  useEffect(() => () => letGo.current(), []);
  // On a slow phone the finger is ahead of the screen: the strokes and the box size are kept the moment they change, and a
  // screen drawn late never puts older strokes back under a finger that still draws.
  const drawing = useRef(false);
  const put = (next: Stroke[]) => { live.current = next; onChange(next); };
  const end = () => { drawing.current = false; letGo.current(); };
  useEffect(() => { if (!drawing.current) live.current = value; }, [value]);
  const pt = (x: number, y: number): [number, number] => [Math.min(1, Math.max(0, x / box.current.w)), Math.min(1, Math.max(0, y / box.current.h))];
  // The responder is made once; its handlers read the latest strokes and size through refs, only when a finger moves.
  const [pan] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { letGo.current = holdPage(pad.current); if (live.current.length < 40) { drawing.current = true; put([...live.current, [pt(e.nativeEvent.locationX, e.nativeEvent.locationY)]]); } },
    onPanResponderMove: (e) => {
      const s = live.current, last = s[s.length - 1];
      if (!drawing.current || !last || last.length >= 600) return;
      const p = pt(e.nativeEvent.locationX, e.nativeEvent.locationY), q = last[last.length - 1]!;
      if (Math.hypot((p[0] - q[0]) * box.current.w, (p[1] - q[1]) * box.current.h) < 2) return;
      put([...s.slice(0, -1), [...last, p]]);
    },
    onPanResponderRelease: end, onPanResponderTerminate: end
  }));
  const segs: Array<{ x: number; y: number; len: number; deg: number }> = [];
  for (const s of value) for (let i = 1; i < s.length; i++) {
    const [x0, y0] = [s[i - 1]![0] * size.w, s[i - 1]![1] * size.h], [x1, y1] = [s[i]![0] * size.w, s[i]![1] * size.h];
    segs.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, len: Math.hypot(x1 - x0, y1 - y0) + 1, deg: (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI });
  }
  const drawn = value.some((s) => s.length > 1);
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>{label}</Text>
      <View ref={pad} accessible accessibilityLabel={label} accessibilityHint="Draw with one finger inside the box" onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; box.current = { w, h }; setSize(box.current); }} {...pan.panHandlers}
        style={{ height: 150, borderWidth: 1, borderColor: c.text2, backgroundColor: '#FFFFFF', overflow: 'hidden' }}>
        {segs.map((s, i) => <View key={i} pointerEvents="none" style={{ position: 'absolute', left: s.x - s.len / 2, top: s.y - 1.5, width: s.len, height: 3, borderRadius: 1.5, backgroundColor: '#0A0A0A', transform: [{ rotate: `${s.deg}deg` }] }} />)}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: c.text2, fontSize: type.small }}>{drawn ? 'Signature drawn.' : 'Sign in the box above.'}</Text>
        <Pressy onPress={() => put([])} label="Draw again"><Text style={{ color: c.text, textDecorationLine: 'underline', fontSize: type.small, padding: space.s }}>Draw again</Text></Pressy>
      </View>
    </View>
  );
}

export { Card };
