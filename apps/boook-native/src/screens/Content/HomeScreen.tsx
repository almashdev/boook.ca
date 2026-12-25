import { torontoToday } from '../Flows/logic';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, RefreshControl, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { StickyCta } from './Sticky';
import { Button, Card, Empty, Field, Note, Reveal, Skeleton, useKeepPlace, useTheme, useTopSpace } from '../../ui';
import { motion, radius, space, type } from '../../theme';
import { PageBlocks } from './PageBlocks';
import { usePage } from './PageScreen';
import { DateField, Pills } from '../Flows/parts';
import { FIVE } from '../../../../../src/lib/offer.ts';

// The site's home, section for section: the "book with an extra ..." word wheel (night, stay, guest, day, km, smile, O,
// then BOOOK), then every section of the home page as native blocks. Under reduced motion the wheel shows the end state.
const WORDS = ['night', 'stay', 'guest', 'day', 'km', 'smile', 'O'];
const SLOT = 64;
// the gold word stands on black in light and dark: the theme's ink turns gold in dark
const BLACK = '#0A0A0A', WHITE = '#FFFFFF';

function Wheel() {
  const { c, reduce } = useTheme();
  const [step, setStep] = useState(reduce ? WORDS.length : 0);
  const y = useRef(new Animated.Value(reduce ? WORDS.length : 0)).current;
  const reveal = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setStep((s) => Math.min(s + 1, WORDS.length)), 1200);
    return () => clearInterval(id);
  }, [reduce]);
  useEffect(() => {
    const ease = Easing.bezier(0.4, 0, 0.2, 1);
    Animated.timing(y, { toValue: step, duration: motion.t3 * 2, easing: ease, useNativeDriver: true }).start();
    if (step >= WORDS.length) Animated.timing(reveal, { toValue: 1, duration: 600, easing: ease, useNativeDriver: true }).start();
  }, [step, y, reveal]);
  const done = step >= WORDS.length;
  return (
    <View accessible accessibilityLabel="Book with an extra night, stay, guest, day, km, smile, BOOOK" style={{ backgroundColor: BLACK, borderRadius: radius.outer, paddingVertical: space.xl, paddingHorizontal: space.l, gap: space.s, overflow: 'hidden' }}>
      <Text style={{ fontSize: type.display, fontWeight: '800', color: WHITE }}>book</Text>
      <Animated.Text style={{ fontSize: type.small, letterSpacing: 2, textTransform: 'uppercase', color: WHITE, opacity: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }) }}>with an extra</Animated.Text>
      <View style={{ height: SLOT, overflow: 'hidden' }}>
        <Animated.View style={{ transform: [{ translateY: y.interpolate({ inputRange: [0, WORDS.length], outputRange: [0, -SLOT * WORDS.length] }) }], opacity: reveal.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
          {WORDS.map((w) => <Text key={w} style={{ height: SLOT, fontSize: 52, lineHeight: SLOT, fontWeight: '800', color: c.accent }}>{w}</Text>)}
        </Animated.View>
        <Animated.Text style={{ position: 'absolute', fontSize: 52, lineHeight: SLOT, fontWeight: '800', color: c.accent, opacity: reveal }}>BOOOK</Animated.Text>
      </View>
      {done ? null : <Text style={{ fontSize: type.small, color: WHITE, opacity: 0.4 }}>BOOOK</Text>}
    </View>
  );
}

/** The home search: what, dates and guests, then the one list with them set. */
function HomeSearch({ go }: { go: (href: string) => void }) {
  const [kind, setKind] = useState(''), [from, setFrom] = useState(''), [to, setTo] = useState(''), [guests, setGuests] = useState('2');
  const today = torontoToday();
  const search = () => go(`/book?guests=${Math.max(1, Number(guests) || 1)}${kind ? `&type=${kind}` : ''}${from && to ? `&from=${from}&to=${to}` : ''}`);
  return (
    <Card>
      <Pills label="What" value={kind} onChange={setKind} options={[{ value: '', label: 'Everything' }, ...FIVE.map((k) => ({ value: k.type, label: k.label }))]} />
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <DateField label="From" value={from} min={today} onChange={(x) => { setFrom(x); if (to && to <= x) setTo(''); }} />
        <DateField label="To" value={to} min={from || today} onChange={setTo} />
      </View>
      <Field label="Guests" value={guests} keyboardType="number-pad" inputMode="numeric" onChangeText={(t) => setGuests(t.replace(/\D/g, '').slice(0, 3))} />
      <Button title="Search" onPress={search} />
    </Card>
  );
}

export function HomeScreen({ go }: { go: (href: string) => void }) {
  const { c } = useTheme();
  const top = useTopSpace();
  const { doc, err, busy, load } = usePage('/');
  const [away, setAway] = useState(false);
  const box = useRef<ScrollViewInstance>(null); const keep = useKeepPlace((y) => box.current?.scrollTo({ y, animated: false }));
  // the word wheel above is the page's hero; the site's own wheel words and h1 would repeat it
  const at = doc?.blocks.findIndex((b) => b.type === 'hero') ?? -1;
  const blocks = doc?.blocks.slice(at + 1) ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <ScrollView ref={box} scrollEventThrottle={64} onContentSizeChange={keep.onContentSizeChange} onScroll={(e) => { keep.onScroll(e); const a = e.nativeEvent.contentOffset.y > 360; if (a !== away) setAway(a); }} style={{ backgroundColor: c.bg }} contentContainerStyle={{ padding: space.l, paddingTop: top, gap: space.xl, paddingBottom: doc?.sticky ? 96 : space.xxl }} refreshControl={<RefreshControl refreshing={busy && !!doc} onRefresh={load} />}>
      <Reveal><Wheel /></Reveal>
      <HomeSearch go={go} />
      {err && doc ? <Note kind="warn">{err.offline ? 'No connection. Showing the copy saved on this phone.' : err.text}</Note> : null}
      {!doc && !err ? <Skeleton lines={5} /> : null}
      {!doc && err ? <View style={{ gap: space.m }}><Empty title={err.offline ? 'No connection' : 'The home page could not load'} body={err.text} /><Button title="Try again" onPress={load} busy={busy} /></View> : null}
      {doc ? <PageBlocks blocks={blocks} go={go} /> : null}
    </ScrollView>
    {doc?.sticky ? <StickyCta cta={doc.sticky} shown={away} go={go} /> : null}
    </View>
  );
}
