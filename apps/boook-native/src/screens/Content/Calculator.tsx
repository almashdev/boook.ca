import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, TextInput, View } from 'react-native';
import { Pressy, useTheme } from '../../ui';
import { HIT, motion, radius, space, type } from '../../theme';
import type { CalculatorData } from '../../api-content';
import { DEFAULT_TIERS, feePct, money, property, vehicle, type Tier } from './calc';
import { Slider } from './Slider';

// "What could you be earning?" of the site's home page, native: the same two tabs, inputs, fee bands and result rows,
// with the numbers counting up in 400 ms. Fee bands and slider defaults come from settings through the server.
const BLACK = '#0A0A0A';

function useCountUp(target: number): number {
  const { reduce } = useTheme();
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (reduce) { from.current = target; Promise.resolve().then(() => setShown(target)); return; }
    const v = new Animated.Value(0); const start = from.current;
    const id = v.addListener(({ value }) => setShown(start + (target - start) * value));
    Animated.timing(v, { toValue: 1, duration: 400, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: false }).start(({ finished }) => { if (finished) from.current = target; });
    return () => v.removeListener(id);
  }, [target, reduce]);
  return shown;
}

function Result({ label, value, negative, raw }: { label: string; value: number; negative?: boolean; raw?: boolean }) {
  const { c } = useTheme();
  const v = useCountUp(value);
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space.m, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <Text style={{ flex: 1, fontSize: type.small, color: c.text2 }}>{label}</Text>
      <Text style={{ fontSize: type.body, fontWeight: '600', color: negative ? c.bad : c.text }}>{raw ? v.toFixed(1) : negative ? `-${money(v)}` : money(v)}</Text>
    </View>
  );
}

function Num({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text }}>{label}</Text>
      <TextInput accessibilityLabel={label} keyboardType="decimal-pad" value={String(value)} onChangeText={(t) => onChange(Math.min(max, Number(t.replace(/[^\d.]/g, '')) || 0))} style={{ minHeight: HIT, borderWidth: 1, borderColor: c.line, borderRadius: radius.inner, paddingHorizontal: space.m, fontSize: type.input, color: c.text, backgroundColor: c.card }} />
    </View>
  );
}

function Pick({ label, options, value, onChange, note }: { label: string; options: string[]; value: string; onChange: (v: string) => void; note?: (o: string) => string | null }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.s }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {options.map((o) => {
          const on = o === value; const n = on ? note?.(o) : null;
          return (
            <Pressable key={o} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(o)} style={{ minHeight: HIT, minWidth: HIT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l, backgroundColor: on ? BLACK : c.card, borderWidth: 1, borderColor: on ? BLACK : c.line, borderRadius: radius.inner }}>
              <Text style={{ fontSize: type.small, fontWeight: '600', color: on ? '#FFFFFF' : c.text }}>{o}</Text>
              {n ? <View style={{ position: 'absolute', top: -8, right: -6, backgroundColor: c.accent, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 }}><Text style={{ fontSize: 11, color: BLACK, fontWeight: '700' }}>{n}</Text></View> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Estimate({ children, annualLabel, annual, go }: { children: React.ReactNode; annualLabel: string; annual: number; go: (h: string) => void }) {
  const { c } = useTheme();
  const a = useCountUp(annual);
  return (
    <View style={{ gap: space.m }}>
      <View style={{ backgroundColor: c.surface, padding: space.l, borderRadius: radius.outer }}>
        <Text accessibilityRole="header" style={{ fontSize: type.h3, fontWeight: '700', color: c.text, marginBottom: space.s }}>Your Estimate</Text>
        {children}
        <View style={{ marginTop: space.l, padding: space.l, backgroundColor: BLACK, borderRadius: radius.inner, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: type.small }}>{annualLabel}</Text>
          <Text style={{ fontSize: type.h1, fontWeight: '800', color: '#C9A84C' }}>{money(a)}</Text>
        </View>
      </View>
      <Text style={{ fontSize: type.small, color: c.text2 }}>Estimates are illustrative. Actual results vary by market, season, and property condition.</Text>
      <Pressy label="Get a Custom Estimate" onPress={() => go('/contact')} style={{ alignSelf: 'flex-start' }}>
        <View style={{ backgroundColor: BLACK, paddingHorizontal: space.xl, minHeight: HIT, justifyContent: 'center', borderRadius: radius.inner }}><Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: type.body }}>Get a Custom Estimate</Text></View>
      </Pressy>
    </View>
  );
}

const d = (m: Record<string, number> | undefined, k: string, fallback: number) => (typeof m?.[k] === 'number' ? m[k]! : fallback);

export function Calculator({ data, go }: { data?: CalculatorData; go: (h: string) => void }) {
  const { c } = useTheme();
  const tiers: Tier[] = data?.tiers.length ? data.tiers : DEFAULT_TIERS;
  const [tab, setTab] = useState<'property' | 'vehicle'>('property');
  const [size, setSize] = useState(tiers[0]!.label);
  const [propType, setPropType] = useState('1BR');
  const [city, setCity] = useState('Toronto');
  const [rate, setRate] = useState(d(data?.property, 'rate', 180));
  const [occ, setOcc] = useState(d(data?.property, 'occupancy', 72));
  const [clean, setClean] = useState(d(data?.property, 'cleaning_fee', 80));
  const [vType, setVType] = useState('Standard');
  const [vRate, setVRate] = useState(d(data?.vehicle, 'rate', 95));
  const [days, setDays] = useState(d(data?.vehicle, 'days', 18));
  const [ins, setIns] = useState(d(data?.vehicle, 'insurance', 200));
  const pct = feePct(size, tiers);
  const note = () => `${Math.round(pct * 100)}%`;
  const p = property({ rate, occupancy: occ, cleaning: clean, pct });
  const v = vehicle({ rate: vRate, days, insurance: ins, pct });
  const fade = useRef(new Animated.Value(1)).current;
  const { reduce } = useTheme();
  const swap = (t: 'property' | 'vehicle') => {
    if (t === tab) return;
    setTab(t);
    if (reduce) return;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: motion.t2, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }).start();
  };
  return (
    <View style={{ gap: space.l }}>
      <View style={{ gap: space.s }}>
        <Text accessibilityRole="header" style={{ fontSize: type.h1, fontWeight: '800', color: c.text }}>What could you be earning?</Text>
        <Text style={{ fontSize: type.body, color: c.text2 }}>Estimate your monthly income from properties or vehicles.</Text>
      </View>
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line }}>
        {(['property', 'vehicle'] as const).map((t) => (
          <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => swap(t)} style={{ minHeight: HIT, paddingHorizontal: space.xl, justifyContent: 'center', borderBottomWidth: 2, marginBottom: -1, borderBottomColor: tab === t ? c.accent : 'transparent' }}>
            <Text style={{ fontSize: type.small, fontWeight: '600', color: tab === t ? c.text : c.text2 }}>{t === 'property' ? 'Property' : 'Vehicle'}</Text>
          </Pressable>
        ))}
      </View>
      <Animated.View style={{ opacity: fade, gap: space.xl }}>
        {tab === 'property' ? (
          <>
            <Pick label="City" options={['Toronto', 'GTA', 'USA Market']} value={city} onChange={setCity} />
            <Pick label="Property Type" options={['Studio', '1BR', '2BR', '3BR+']} value={propType} onChange={setPropType} />
            <Num label="Avg Nightly Rate" value={rate} max={1500} onChange={setRate} />
            <Slider label="Avg Nightly Rate" value={rate} min={50} max={1500} onChange={setRate} hint={['$50', '$1,500']} />
            <View style={{ gap: space.xs }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontSize: type.small, fontWeight: '600', color: c.text }}>Occupancy Rate</Text><Text style={{ fontSize: type.small, fontWeight: '700', color: c.accentInk }}>{occ}%</Text></View>
              <Slider label="Occupancy Rate" value={occ} min={50} max={95} onChange={setOcc} hint={['50%', '95%']} />
            </View>
            <Num label="Cleaning Fee / Turnover" value={clean} max={5000} onChange={setClean} />
            <Pick label="Portfolio Size" options={tiers.map((t) => t.label)} value={size} onChange={setSize} note={note} />
            <Estimate annualLabel="Annual Projection" annual={p.annual} go={go}>
              <Result label="Gross Monthly Revenue" value={p.gross} /><Result label="Est. Bookings / Month" value={p.bookings} raw />
              <Result label="Cleaning Revenue" value={p.cleaningRev} /><Result label={`BOOOK Fee (${Math.round(pct * 100)}%)`} value={p.fee} negative /><Result label="Net Owner Payout" value={p.net} />
            </Estimate>
          </>
        ) : (
          <>
            <Pick label="Vehicle Type" options={['Economy', 'Standard', 'Premium', 'Luxury']} value={vType} onChange={setVType} />
            <Num label="Daily Rental Rate" value={vRate} max={500} onChange={setVRate} />
            <Slider label="Daily Rental Rate" value={vRate} min={20} max={500} onChange={setVRate} hint={['$20', '$500']} />
            <View style={{ gap: space.xs }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontSize: type.small, fontWeight: '600', color: c.text }}>Days Rented / Month</Text><Text style={{ fontSize: type.small, fontWeight: '700', color: c.accentInk }}>{days} days</Text></View>
              <Slider label="Days Rented / Month" value={days} min={0} max={30} onChange={setDays} hint={['0', '30']} />
            </View>
            <Num label="Monthly Insurance" value={ins} max={5000} onChange={setIns} />
            <Pick label="Fleet Size" options={tiers.map((t) => t.label)} value={size} onChange={setSize} note={note} />
            <Estimate annualLabel="Annual Projection" annual={v.annual} go={go}>
              <Result label="Gross Monthly Revenue" value={v.gross} /><Result label={`BOOOK Fee (${Math.round(pct * 100)}%)`} value={v.fee} negative />
              <Result label="Insurance" value={ins} negative /><Result label="Net Monthly Payout" value={v.net} />
            </Estimate>
          </>
        )}
      </Animated.View>
    </View>
  );
}
