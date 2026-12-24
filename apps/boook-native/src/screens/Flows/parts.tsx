import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, Modal, PanResponder, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import type { Answer } from '@almash/kit/native-app/api-core';
import { Button, Card, H2, Note, P, Pressy, Screen, Skeleton, useTheme } from '../../ui';
import { HIT, radius, space, type } from '../../theme';
import type { Stroke } from '../../api-flows';
import { calendarDay, dayPickable, monthGrid, monthTitle } from './logic';

/** Loads one answer and keeps it; `load()` runs it again (pull to refresh, Try again). */
export function useLoad<T>(fetcher: () => Promise<Answer<T>>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<{ text: string; code: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const key = deps.join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => { setLoading(true); const r = await fetcher(); if (r.ok) { setData(r.data); setError(null); } else setError({ text: r.error, code: r.code }); setLoading(false); }, [key]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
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
export function Callout({ kind = 'note', title, children }: { kind?: 'note' | 'bad'; title?: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole={kind === 'bad' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ borderLeftWidth: 4, borderLeftColor: kind === 'bad' ? c.bad : c.accent, backgroundColor: c.card, padding: space.m, gap: space.xs }}>
      {title ? <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{title}</Text> : null}
      {typeof children === 'string' ? <Text style={{ color: c.text, fontSize: 15, lineHeight: 21 }}>{children}</Text> : children}
    </View>
  );
}
export function Fact({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.l, paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <Text style={{ color: strong ? c.text : c.text2, fontSize: type.body, fontWeight: strong ? '700' : '400', flexShrink: 1 }}>{k}</Text>
      <Text style={{ color: c.text, fontSize: type.body, fontWeight: strong ? '700' : '600', textAlign: 'right', flexShrink: 1 }}>{v}</Text>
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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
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
export const linkOut = (url: string) => { Linking.openURL(url).catch(() => {}); };

/** The shared line: Call, Text and WhatsApp (nothing until the number is in settings). */
export function LineButtons({ phone }: { phone: string | null }) {
  if (!phone) return null;
  const shown = phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');
  return (
    <View style={{ gap: space.s }}>
      <Button title={`Call ${shown}`} onPress={() => linkOut(`tel:${phone}`)} />
      <Button title="Text us" kind="quiet" onPress={() => linkOut(`sms:${phone}`)} />
      <Button title="WhatsApp" kind="quiet" onPress={() => linkOut(`https://wa.me/${phone.replace(/\D/g, '')}`)} />
    </View>
  );
}

/** A form in a sheet that scrolls and moves with the keyboard (the site's pop-up form). */
export function FormModal({ open, onClose, title, subtitle, children }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={onClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ maxHeight: '92%', backgroundColor: c.bg, borderTopLeftRadius: radius.outer, borderTopRightRadius: radius.outer }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: space.l, gap: space.m, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: c.text, fontSize: type.h3, fontWeight: '700' }}>{title}</Text>{subtitle ? <Text numberOfLines={1} style={{ color: c.text2, fontSize: type.small }}>{subtitle}</Text> : null}</View>
          <Pressy onPress={onClose} label="Close"><Text style={{ color: c.text2, fontSize: 28, paddingHorizontal: space.s }}>×</Text></Pressy>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.l, gap: space.m }}>{children}</ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A date field: shows the day and opens a month grid. Taken nights are struck through; they can still be picked, and the form
 *  then offers the next free dates and an alert. */
export function DateField({ label, value, min, taken, onChange }: { label: string; value: string; min: string; taken?: Array<[string, string]>; onChange: (d: string) => void }) {
  const { c } = useTheme();
  const start = value || min;
  const [open, setOpen] = useState(false);
  const [ym, setYm] = useState<[number, number]>([+start.slice(0, 4), +start.slice(5, 7) - 1]);
  const cells = monthGrid(ym[0], ym[1]);
  const move = (d: number) => setYm(([y, m]) => { const n = m + d; return n < 0 ? [y - 1, 11] : n > 11 ? [y + 1, 0] : [y, n]; });
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <Text style={{ color: c.text2, fontSize: type.small }}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? calendarDay(value) : 'pick a date'}`} onPress={() => setOpen(true)} style={{ minHeight: HIT, justifyContent: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: space.m }}>
        <Text style={{ color: value ? c.text : c.text2, fontSize: 15 }}>{value ? calendarDay(value) : 'Pick a date'}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setOpen(false)} />
        <View style={{ backgroundColor: c.card, padding: space.l, gap: space.m, borderTopLeftRadius: radius.outer, borderTopRightRadius: radius.outer }}>
          <H2>{label}</H2>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressy onPress={() => move(-1)} label="Previous month"><Text style={{ color: c.ink, fontSize: 24, paddingHorizontal: space.l }}>‹</Text></Pressy>
            <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{monthTitle(ym[0], ym[1])}</Text>
            <Pressy onPress={() => move(1)} label="Next month"><Text style={{ color: c.ink, fontSize: 24, paddingHorizontal: space.l }}>›</Text></Pressy>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} style={{ width: '14.28%', textAlign: 'center', color: c.text2, fontSize: type.small }}>{d}</Text>)}
            {cells.map((d, i) => {
              const ok = d !== null && dayPickable(d, min), gone = ok && !dayPickable(d, min, taken);
              return (
                <View key={i} style={{ width: '14.28%', alignItems: 'center' }}>
                  {d ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`${calendarDay(d)}${gone ? ', taken' : ''}`} accessibilityState={{ disabled: !ok, selected: d === value }} disabled={!ok} onPress={() => { onChange(d); setOpen(false); }}
                      style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center', backgroundColor: d === value ? c.ink : 'transparent', borderRadius: HIT / 2 }}>
                      <Text style={{ color: d === value ? c.onInk : ok ? c.text : c.text2, opacity: ok ? 1 : 0.4, fontSize: 15, textDecorationLine: gone ? 'line-through' : 'none' }}>{+d.slice(8)}</Text>
                    </Pressable>) : null}
                </View>);
            })}
          </View>
          {taken?.length ? <Text style={{ color: c.text2, fontSize: type.small }}>Days with a line through them are taken.</Text> : null}
          <Button title="Close" kind="quiet" onPress={() => setOpen(false)} />
        </View>
      </Modal>
    </View>
  );
}

/** Draw your signature with a finger or a pen. The strokes go to the server, which makes the PNG the database accepts. */
export function SignaturePad({ value, onChange, label = 'Draw your signature' }: { value: Stroke[]; onChange: (s: Stroke[]) => void; label?: string }) {
  const { c } = useTheme();
  const [size, setSize] = useState({ w: 300, h: 150 });
  const live = useRef<Stroke[]>(value);
  const box = useRef(size);
  useEffect(() => { live.current = value; box.current = size; }, [value, size]);
  const pt = (x: number, y: number): [number, number] => [Math.min(1, Math.max(0, x / box.current.w)), Math.min(1, Math.max(0, y / box.current.h))];
  // The responder is made once; its handlers read the latest strokes and size through refs, only when a finger moves.
  const [pan] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { if (live.current.length < 40) onChange([...live.current, [pt(e.nativeEvent.locationX, e.nativeEvent.locationY)]]); },
    onPanResponderMove: (e) => {
      const s = live.current, last = s[s.length - 1];
      if (!last || last.length >= 600) return;
      const p = pt(e.nativeEvent.locationX, e.nativeEvent.locationY), q = last[last.length - 1]!;
      if (Math.hypot((p[0] - q[0]) * box.current.w, (p[1] - q[1]) * box.current.h) < 2) return;
      onChange([...s.slice(0, -1), [...last, p]]);
    }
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
      <View accessible accessibilityLabel={label} accessibilityHint="Draw with one finger inside the box" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} {...pan.panHandlers}
        style={{ height: 150, borderWidth: 1, borderColor: c.text2, backgroundColor: '#FFFFFF', overflow: 'hidden' }}>
        {segs.map((s, i) => <View key={i} pointerEvents="none" style={{ position: 'absolute', left: s.x - s.len / 2, top: s.y - 1.5, width: s.len, height: 3, borderRadius: 1.5, backgroundColor: '#0A0A0A', transform: [{ rotate: `${s.deg}deg` }] }} />)}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: c.text2, fontSize: type.small }}>{drawn ? 'Signature drawn.' : 'Sign in the box above.'}</Text>
        <Pressy onPress={() => onChange([])} label="Draw again"><Text style={{ color: c.text, textDecorationLine: 'underline', fontSize: type.small, padding: space.s }}>Draw again</Text></Pressy>
      </View>
    </View>
  );
}

export { Card };
