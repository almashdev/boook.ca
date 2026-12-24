import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Field, H2, P, useTheme } from '../../ui';
import { space } from '../../theme';
import type { HouseGuideFields } from '../../api-account';
import { account } from './store';
import { Chips, KV, Section, State, useAction, useLoad, useMsg } from './common';
import { GUIDE_PARTS } from './StayPlan';
import { day, money, month, monthDays, plural, shiftMonth } from './logic';

// The owner's extra tools (site: /owner/performance, the month calendar and the house guide of a property).
const pct = (v: number | null) => (v === null ? 'none yet' : `${Math.round(v * 100)}%`), cash = (v: number | null) => (v === null ? 'none yet' : money(v));

/** Occupancy, rates and revenue by month, from real nights. One bar a month, with last year as the thin line. */
export function Performance({ start = false }: { start?: boolean }) {
  const { c } = useTheme(); const [open, setOpen] = useState(start); const [property, setProperty] = useState('');
  const l = useLoad(() => account.performance(property), [property]);
  if (!open) return <Section title="Performance"><P quiet>Occupancy, average nightly rate and revenue by month, counted from your real stays.</P><Button kind="quiet" title="See the numbers" onPress={() => setOpen(true)} /></Section>;
  return (
    <Section title="Performance">
      <State l={l}>{(p) => { const top = Math.max(1, ...p.rows.flatMap((x) => [x.now?.revenue_cents ?? 0, x.before?.revenue_cents ?? 0])); return <>
        {p.properties.length > 1 ? <Chips label="Property" value={property} options={[['', 'All'], ...p.properties.map((x) => [x.id, x.title] as [string, string])]} onChange={setProperty} /> : null}
        {p.months.length === 0 ? <P quiet>Your numbers start on the day your first property goes live.</P> : <>
          <P quiet>The last 12 months. Revenue is before our fee. Your own nights and blocked nights are left out.</P>
          <KV k="Occupancy" v={`${pct(p.total.occupancy)} (${p.total.booked} of ${p.total.available} nights)`} /><KV k="Average nightly rate" v={cash(p.total.nightly_cents)} /><KV k="Revenue per open night" v={cash(p.total.per_available_cents)} /><KV k="Revenue" v={money(p.total.revenue_cents)} />
          <KV k="Next 90 days" v={`${pct(p.ahead.occupancy)} booked, ${money(p.ahead.revenue_cents)}`} />
          <H2>Revenue by month</H2><P quiet>The bar is the month. The thin line is the same month a year before.</P>
          {p.rows.map((x) => { const v = x.now?.revenue_cents ?? 0, b = x.before?.revenue_cents ?? 0; return (
            <View key={x.month} accessible accessibilityLabel={`${month(x.month)}: ${x.now ? money(v) : 'not live yet'}${x.before ? `. A year before: ${money(b)}` : ''}`} style={{ gap: 2 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: c.text2 }}>{month(x.month)}</Text><Text style={{ color: c.text, fontWeight: '600' }}>{x.now ? money(v) : 'Not live yet'}</Text></View>
              <View style={{ height: 10, backgroundColor: c.surface }}><View style={{ height: 10, width: `${(v / top) * 100}%`, backgroundColor: c.accent }} /></View>
              {x.before ? <View style={{ height: 3, width: `${(b / top) * 100}%`, backgroundColor: c.text2 }} /> : null}
            </View>); })}</>}
      </>; }}</State>
      <Button kind="quiet" title="Close" onPress={() => setOpen(false)} />
    </Section>);
}

/** One month of a property: guest stays, own nights and blocks, on a grid and as a list. */
export function MonthView({ id, tick }: { id: string; tick: unknown }) {
  const { c } = useTheme(); const [m, setM] = useState(''); const l = useLoad(() => account.calendar(id, m), [id, m, tick]);
  const tone = { stay: ['#0A0A0A', '#FFFFFF'], own: [c.accent, '#0A0A0A'], block: [c.line, c.text] } as const;
  return (
    <Section title="Month by month">
      <State l={l}>{(v) => { const g = monthDays(v.month); const on = (d: string) => v.spans.find((s) => s.from <= d && s.to > d); return <>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.s }}><Button kind="quiet" title="Earlier" onPress={() => setM(shiftMonth(v.month, -1))} /><Text accessibilityRole="header" style={{ fontWeight: '700', color: c.text, flexShrink: 1, textAlign: 'center' }}>{month(v.month)}</Text><Button kind="quiet" title="Later" onPress={() => setM(shiftMonth(v.month, 1))} /></View>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} style={{ width: '14.28%', textAlign: 'center', color: c.text2, fontSize: 12 }}>{d}</Text>)}
          {g.map((d, i) => { const s = d ? on(d) : undefined, t = s ? tone[s.kind] : null; return <View key={i} style={{ width: '14.28%', height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: s?.kind === 'stay' ? c.text : c.line, backgroundColor: t ? t[0] : 'transparent' }}><Text style={{ color: t ? t[1] : c.text, fontWeight: d === v.today ? '700' : '400', textDecorationLine: d === v.today ? 'underline' : 'none' }}>{d ? Number(d.slice(8)) : ''}</Text></View>; })}</View>
        <P quiet>Dark: a guest stay. Gold: your own nights. Grey: not available.</P>
        {v.spans.length === 0 ? <P quiet>Nothing booked or blocked in this month.</P> : v.spans.map((s) => <KV key={s.kind + s.from} k={`${day(s.from)} to ${day(s.to)}`} v={`${s.label}${s.kind === 'stay' && s.nights ? `, ${plural(s.nights, 'night')}` : ''}`} />)}
      </>; }}</State>
    </Section>);
}

const EMPTY: HouseGuideFields = { wifi_name: '', wifi_password: '', parking: '', heating: '', garbage: '', appliances: '', shutoffs: '', nearby: '' };
/** The owner writes the house guide; a guest reads it only while their check-in details are open. */
export function GuideEditor({ id, start = false }: { id: string; start?: boolean }) {
  const [f, setF] = useState<HouseGuideFields | null>(null); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  const set = (k: keyof HouseGuideFields) => (x: string) => setF((v) => ({ ...(v ?? EMPTY), [k]: x }));
  const open = () => account.ownerGuide(id).then((r) => { if (!r.ok) return setMsg({ kind: 'bad', text: r.error }); const g = r.data.guide; setF(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, g?.[k as keyof HouseGuideFields] ?? ''])) as unknown as HouseGuideFields); });
  useEffect(() => { if (start) void open(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, for a link that names the guide
  return (
    <Section title="House guide">
      <P quiet>What your guests need to know: wifi, parking, heating, garbage day. A guest sees it only while their check-in details are open. Keep the wifi password here, never in the description.</P>
      {!f ? <Button kind="quiet" title="Write or change the guide" onPress={open} /> : <>
        <Field label="Wifi name" value={f.wifi_name ?? ''} onChangeText={set('wifi_name')} maxLength={100} autoCapitalize="none" /><Field label="Wifi password" value={f.wifi_password ?? ''} onChangeText={set('wifi_password')} maxLength={100} autoCapitalize="none" autoCorrect={false} />
        {GUIDE_PARTS.map(([k, label, help]) => <Field key={k} label={`${label}. ${help}`} value={f[k] ?? ''} onChangeText={set(k)} multiline maxLength={k === 'appliances' || k === 'nearby' ? 4000 : 2000} />)}
        <Button title="Save the house guide" busy={busy} onPress={() => run(() => account.ownerGuideSave(id, f), 'Saved.')} /><Button kind="quiet" title="Close" onPress={() => setF(null)} /></>}
      {msg ? note : null}
    </Section>);
}
