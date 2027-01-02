import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, TextInput, View } from 'react-native';
import { amountText } from '@almash/kit/native-app/typing';
import { Pressy, useTheme } from '../../ui';
import { HIT, radius, space, type } from '../../theme';
import type { CalculatorData } from '../../api-content';
import { DEFAULT_TIERS, feePct, money, property, type Tier } from './calc';
import { Slider } from './Slider';

// "What could you be earning?" of the site's /owners page, native: the same inputs, fee bands and result rows,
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
  const { c } = useTheme(); const [typed, setTyped] = useState('');
  const num = (t: string) => Math.min(max, Number(amountText(t)) || 0), shown = typed && num(typed) === value ? typed : String(value);
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text }}>{label}</Text>
      <TextInput accessibilityLabel={label} keyboardType="decimal-pad" value={shown} onChangeText={(t) => { const x = t.replace(/[^\d.,]/g, '').replace(/^0+(?=\d)/, ''); setTyped(num(x) === Number(amountText(x)) ? x : ''); onChange(num(x)); }} style={{ minHeight: HIT, borderWidth: 1, borderColor: c.line, borderRadius: radius.inner, paddingHorizontal: space.m, fontSize: type.input, color: c.text, backgroundColor: c.card }} />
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

function Estimate({ children, annualLabel, annual, ask, go }: { children: React.ReactNode; annualLabel: string; annual: number; ask: { role: string; city?: string; message: string }; go: (h: string) => void }) {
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
      <Pressy label="Get a Custom Estimate" onPress={() => go(`/contact?${Object.entries(ask).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`)} style={{ alignSelf: 'flex-start' }}>
        <View style={{ backgroundColor: BLACK, paddingHorizontal: space.xl, minHeight: HIT, justifyContent: 'center', borderRadius: radius.inner }}><Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: type.body }}>Get a Custom Estimate</Text></View>
      </Pressy>
    </View>
  );
}

const d = (m: Record<string, number> | undefined, k: string, fallback: number) => (typeof m?.[k] === 'number' ? m[k]! : fallback);

export function Calculator({ data, go }: { data?: CalculatorData; go: (h: string) => void }) {
  const { c } = useTheme();
  const tiers: Tier[] = data?.tiers.length ? data.tiers : DEFAULT_TIERS;
  const [size, setSize] = useState(tiers[0]!.label);
  const [propType, setPropType] = useState('1BR');
  const [city, setCity] = useState('Toronto');
  const [rate, setRate] = useState(d(data?.property, 'rate', 180));
  const [occ, setOcc] = useState(d(data?.property, 'occupancy', 72));
  const [clean, setClean] = useState(d(data?.property, 'cleaning_fee', 80));
  const pct = feePct(size, tiers);
  const note = () => `${Math.round(pct * 100)}%`;
  const p = property({ rate, occupancy: occ, cleaning: clean, pct, stay: data?.property.average_stay, cleaningTo: data?.cleaning_to });
  const [rLo, rHi, oLo, oHi] = [d(data?.property, 'rate_min', 50), d(data?.property, 'rate_max', 1500), d(data?.property, 'occupancy_min', 50), d(data?.property, 'occupancy_max', 95)];
  return (
    <View style={{ gap: space.l }}>
      <View style={{ gap: space.s }}>
        <Text accessibilityRole="header" style={{ fontSize: type.h1, fontWeight: '800', color: c.text }}>What could you be earning?</Text>
        <Text style={{ fontSize: type.body, color: c.text2 }}>Estimate the monthly income of your small stay.</Text>
      </View>
      <Pick label="City" options={['Toronto', 'GTA']} value={city} onChange={setCity} />
      <Pick label="Property Type" options={['Studio', '1BR', '2BR', '3BR+']} value={propType} onChange={setPropType} />
      <Num label="Avg Nightly Rate" value={rate} max={rHi} onChange={setRate} />
      <Slider label="Avg Nightly Rate" value={rate} min={rLo} max={rHi} onChange={setRate} hint={[money(rLo), money(rHi)]} />
      <View style={{ gap: space.xs }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontSize: type.small, fontWeight: '600', color: c.text }}>Occupancy Rate</Text><Text style={{ fontSize: type.small, fontWeight: '700', color: c.accentInk }}>{occ}%</Text></View>
        <Slider label="Occupancy Rate" value={occ} min={oLo} max={oHi} onChange={setOcc} hint={[`${oLo}%`, `${oHi}%`]} />
      </View>
      <Num label="Cleaning Fee / Turnover" value={clean} max={5000} onChange={setClean} />
      <Pick label="How many you list" options={tiers.map((t) => t.label)} value={size} onChange={setSize} note={note} />
      <Estimate annualLabel="Annual Projection" annual={p.annual} go={go} ask={{ role: 'Property Owner', city, message: `I would like an estimate for my ${propType} in ${city}. I tried ${money(rate)} a night at ${occ}% occupancy.` }}>
        <Result label="Gross Monthly Revenue" value={p.gross} /><Result label="Bookings per month, about" value={p.bookings} raw />
        {data?.cleaning_to === 'owner' ? <Result label="Cleaning Revenue" value={p.cleaningRev} /> : null}<Result label={`BOOOK Fee (${Math.round(pct * 100)}%)`} value={p.fee} negative /><Result label="Net Owner Payout" value={p.net} />
      </Estimate>
    </View>
  );
}
