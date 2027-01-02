import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, LayoutAnimation, Platform, Pressable, ScrollView, Text, UIManager, View } from 'react-native';
import { Photo, Pressy, Reveal, useTheme, useWide } from '../../ui';
import { HIT, motion, radius, space, type } from '../../theme';
import type { Block, Board, Run, Stat, Tone } from '../../api-content';
import { Calculator } from './Calculator';
import { glyph } from './icons';

// Draws a PageDoc's blocks natively with the site's own look: black, gold and warm paper bands, hero with image and overlay,
// feature cards with icon tiles, numbered steps, stat tiles, score dial, bars, accordions, buttons and the call bands.
// Motion is the site's: 120 / 200 / 240 ms ease-in-out, 40 ms stagger, nothing moves under reduced motion.
type Go = (href: string) => void;
const BLACK = '#0A0A0A';
const GOLD = '#C9A84C';
const ease = Easing.bezier(0.4, 0, 0.2, 1);
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) UIManager.setLayoutAnimationEnabledExperimental(true);

/** Text colours for the surface a block sits on. */
function useInk(tone: Tone | undefined) {
  const { c } = useTheme();
  return tone === 'dark'
    ? { text: '#FFFFFF', quiet: 'rgba(255,255,255,0.65)', accent: GOLD, line: 'rgba(255,255,255,0.14)', card: 'rgba(255,255,255,0.07)', dark: true }
    : { text: c.text, quiet: c.text2, accent: c.accentInk, line: c.line, card: c.card, dark: false };
}

function Runs({ runs, go, tone, size = type.body }: { runs: Run[]; go: Go; tone?: Tone; size?: number }) {
  const k = useInk(tone);
  const { c } = useTheme();
  return (
    <Text style={{ fontSize: size, lineHeight: Math.round(size * 1.5), color: k.quiet === k.text ? k.text : tone === 'dark' ? k.quiet : c.text }}>
      {runs.map((r, i) => {
        const style = { ...(r.b ? { fontWeight: '700' as const } : {}), ...(r.i ? { fontStyle: 'italic' as const } : {}), ...(r.code ? { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', backgroundColor: c.surface } : {}) };
        return r.href
          ? <Text key={i} accessibilityRole="link" onPress={() => go(r.href!)} style={{ ...style, color: k.accent, textDecorationLine: 'underline' }}>{r.t}</Text>
          : <Text key={i} style={style}>{r.t}</Text>;
      })}
    </Text>
  );
}

function IconTile({ name, dark }: { name?: string; dark?: boolean }) {
  const { c } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 44, height: 44, borderRadius: radius.inner, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(201,168,76,0.16)' : c.surface }}>
      <Text style={{ fontSize: 20, color: dark ? GOLD : c.accentInk, fontWeight: '700' }}>{glyph(name)}</Text>
    </View>
  );
}

/** A question that opens in 200 ms: the answer fades in, the plus turns into a minus. */
function Accordion({ items, go, tone }: { items: Array<{ q: string; a: Run[] }>; go: Go; tone?: Tone }) {
  const { c, reduce } = useTheme();
  const k = useInk(tone);
  const [open, setOpen] = useState<number | null>(null);
  const toggle = (i: number) => {
    if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.create(motion.t2, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
    setOpen(open === i ? null : i);
  };
  return (
    <View style={{ gap: space.s }}>
      {items.map((it, i) => (
        <View key={i} style={{ backgroundColor: k.card, borderRadius: radius.outer, borderWidth: 1, borderColor: k.line, padding: space.l, gap: space.s }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === i }} accessibilityLabel={it.q} onPress={() => toggle(i)} style={{ minHeight: HIT, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Text style={{ flex: 1, fontSize: type.h3, fontWeight: '600', color: k.text }}>{it.q}</Text>
            <Turn open={open === i}><Text style={{ fontSize: type.h2, color: k.accent }}>+</Text></Turn>
          </Pressable>
          {open === i ? <FadeIn><Runs runs={it.a} go={go} tone={tone} /></FadeIn> : null}
        </View>
      ))}
      {tone === 'dark' ? null : <View style={{ height: 0, backgroundColor: c.line }} />}
    </View>
  );
}
function Turn({ open, children }: { open: boolean; children: ReactNode }) {
  const { reduce } = useTheme();
  const v = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => { if (reduce) v.setValue(open ? 1 : 0); else Animated.timing(v, { toValue: open ? 1 : 0, duration: motion.t2, easing: ease, useNativeDriver: true }).start(); }, [open, reduce, v]);
  return <Animated.View style={{ transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '135deg'] }) }] }}>{children}</Animated.View>;
}
function FadeIn({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const { reduce } = useTheme();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (!reduce) Animated.timing(v, { toValue: 1, duration: motion.t2, delay, easing: ease, useNativeDriver: true }).start(); }, [delay, reduce, v]);
  return <Animated.View style={{ opacity: v }}>{children}</Animated.View>;
}

function Btn({ label, href, style, go, tone }: { label: string; href: string; style: 'solid' | 'outline'; go: Go; tone?: Tone }) {
  const { c } = useTheme();
  const dark = tone === 'dark';
  const solid = style === 'solid';
  const bg = solid ? (dark ? '#FFFFFF' : BLACK) : 'transparent';
  const fg = solid ? (dark ? BLACK : '#FFFFFF') : dark ? '#FFFFFF' : c.text;
  return (
    <Pressy label={label} onPress={() => go(href)} role="link" style={{ alignSelf: 'flex-start' }}>
      <View style={{ minHeight: HIT, paddingHorizontal: space.xl, justifyContent: 'center', backgroundColor: bg, borderWidth: solid ? 0 : 1, borderColor: fg, borderRadius: radius.inner }}>
        <Text style={{ fontSize: type.body, fontWeight: '600', color: fg }}>{label}</Text>
      </View>
    </Pressy>
  );
}

function Bars({ chart, tone }: { chart: NonNullable<Board['chart']>; tone?: Tone }) {
  const { c, reduce } = useTheme();
  const k = useInk(tone);
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (!reduce) Animated.timing(v, { toValue: 1, duration: motion.t3, easing: ease, useNativeDriver: false }).start(); }, [reduce, v]);
  return (
    <View style={{ gap: space.s }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: k.quiet }}>{chart.caption}</Text>
      {chart.columns ? (
        <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s, alignItems: 'flex-end' }}>
          {chart.bars.map((b, i) => (
            <View key={i} style={{ width: 52, alignItems: 'center', gap: space.xs }} accessible accessibilityLabel={`${b.label}: ${b.value}`}>
              <Text style={{ fontSize: 11, color: k.quiet }}>{b.value}</Text>
              <Animated.View style={{ width: 28, borderRadius: 6, backgroundColor: c.accent, height: v.interpolate({ inputRange: [0, 1], outputRange: [3, Math.max(3, b.share * 110)] }) }} />
              <Text style={{ fontSize: 11, color: k.quiet }}>{b.label}</Text>
            </View>
          ))}
        </ScrollView>
      ) : chart.bars.map((b, i) => (
        <View key={i} accessible accessibilityLabel={`${b.label}: ${b.value}`} style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontSize: type.small, color: k.text }}>{b.label}</Text><Text style={{ fontSize: type.small, fontWeight: '600', color: k.text }}>{b.value}</Text></View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: k.line }}><Animated.View style={{ height: 8, borderRadius: 4, backgroundColor: c.accent, width: v.interpolate({ inputRange: [0, 1], outputRange: ['3%', `${Math.max(3, Math.round(b.share * 100))}%`] }) }} /></View>
        </View>
      ))}
    </View>
  );
}

function StatTiles({ items, tone }: { items: Stat[]; tone?: Tone }) {
  const { c } = useTheme();
  const k = useInk(tone);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {items.map((s, i) => (
        <View key={`${s.label}${i}`} style={{ flexGrow: 1, maxWidth: '100%' }}><Reveal i={i}>
          <View accessible accessibilityLabel={`${s.value}${s.unit ? ` ${s.unit}` : ''}, ${s.label}`} style={{ width: items.length === 1 ? '100%' : undefined, minWidth: 150, flexGrow: 1, backgroundColor: k.dark ? 'rgba(255,255,255,0.07)' : c.surface, borderRadius: radius.inner, padding: space.m, gap: space.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' }}>
              <Text style={{ fontSize: type.h1, fontWeight: '800', color: k.text }}>{s.value}</Text>
              {s.unit ? <Text style={{ fontSize: type.small, fontWeight: '600', color: k.quiet }}>{s.unit}</Text> : null}
            </View>
            <Text style={{ fontSize: type.small, color: k.quiet }}>{s.label}</Text>
            {typeof s.meter === 'number' ? <View style={{ height: 4, borderRadius: 2, backgroundColor: k.line, marginTop: 2 }}><View style={{ height: 4, borderRadius: 2, width: `${Math.round(s.meter * 100)}%`, backgroundColor: c.accent }} /></View> : null}
          </View>
        </Reveal></View>
      ))}
    </View>
  );
}

function Dial({ g, tone }: { g: NonNullable<Board['gauge']>; tone?: Tone }) {
  const { c } = useTheme();
  const k = useInk(tone);
  const s = g.value / g.max;
  const col = s >= 0.7 ? c.ok : s >= 0.4 ? k.text : c.accent;
  return (
    <View accessible accessibilityLabel={`${g.label}: ${g.value} of ${g.max}`} style={{ alignItems: 'center', gap: space.s }}>
      <View style={{ width: 112, height: 112, borderRadius: 56, borderWidth: 10, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: 112, height: 112, borderRadius: 56, borderWidth: 10, borderColor: col, opacity: 0.25 + 0.75 * s }} />
        <Text style={{ fontSize: type.display, fontWeight: '800', color: k.text }}>{g.value}</Text>
        <Text style={{ fontSize: 11, color: k.quiet }}>of {g.max}</Text>
      </View>
      <View style={{ width: 112, height: 6, borderRadius: 3, backgroundColor: k.line }}><View style={{ width: `${Math.round(s * 100)}%`, height: 6, borderRadius: 3, backgroundColor: col }} /></View>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: k.quiet }}>{g.label}</Text>
    </View>
  );
}

function BoardCard({ b, go, tone }: { b: Board; go: Go; tone?: Tone }) {
  const { c } = useTheme();
  const k = useInk(tone);
  const [more, setMore] = useState(false);
  const [lead, ...rest] = b.paras;
  const cut = b.title.indexOf(': ');
  return (
    <View style={{ backgroundColor: k.card, borderWidth: 1, borderColor: k.line, borderRadius: radius.outer, padding: space.l, gap: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        {b.icon ? <IconTile name={b.icon} dark={k.dark} /> : null}
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: type.h3, fontWeight: '700', color: k.text }}>{cut > 0 ? <><Text style={{ color: k.quiet, fontWeight: '600' }}>{b.title.slice(0, cut)}: </Text>{b.title.slice(cut + 2)}</> : b.title}</Text>
      </View>
      {b.gauge ? <Dial g={b.gauge} tone={tone} /> : null}
      {b.stats?.length ? <StatTiles items={b.stats} tone={tone} /> : null}
      {b.specs?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {b.specs.map(([a, v]) => <View key={a} style={{ minWidth: 140, flexGrow: 1, backgroundColor: k.dark ? 'rgba(255,255,255,0.07)' : c.surface, borderRadius: radius.inner, padding: space.m }}><Text style={{ fontSize: 11, color: k.quiet }}>{a}</Text><Text style={{ fontSize: type.body, fontWeight: '600', color: k.text }}>{v}</Text></View>)}
        </View>
      ) : null}
      {b.chart ? <Bars chart={b.chart} tone={tone} /> : null}
      {b.swatches?.length ? (
        <View style={{ gap: space.s }}>
          {b.swatches.map((s) => (
            <View key={s.name} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: s.colour ?? c.surface, borderWidth: 1, borderColor: k.line }} />
              <Text style={{ fontSize: type.body, color: k.text }}>{s.name}{s.code ? <Text style={{ color: k.quiet }}>{`  ${s.code}`}</Text> : null}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {b.timeline?.length ? (
        <View style={{ gap: space.s }}>
          {b.timeline.map((t, i) => (
            <Pressable key={i} disabled={!t.href} accessibilityRole={t.href ? 'link' : 'text'} onPress={() => t.href && go(t.href)} style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', minHeight: t.href ? HIT : undefined }}>
              {t.when ? <View style={{ backgroundColor: c.accent, borderRadius: 10, paddingHorizontal: space.s, paddingVertical: 2 }}><Text style={{ fontSize: 11, fontWeight: '700', color: BLACK }}>{t.when}</Text></View> : null}
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '600', color: t.href ? k.accent : k.text }}>{t.title}</Text>{t.sub ? <Text style={{ fontSize: type.small, color: k.quiet }}>{t.sub}</Text> : null}</View>
            </Pressable>
          ))}
        </View>
      ) : null}
      {b.table ? <Tbl head={b.table.head} rows={b.table.rows} tone={tone} /> : null}
      {lead ? <Text style={{ fontSize: type.body, lineHeight: 24, color: k.quiet }}>{lead}</Text> : null}
      {rest.length ? (
        <View style={{ gap: space.s }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: more }} onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.create(motion.t2, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity)); setMore(!more); }} style={{ minHeight: HIT, justifyContent: 'center' }}>
            <Text style={{ fontSize: type.small, fontWeight: '700', color: k.accent }}>{more ? 'Show less' : 'Read more'}</Text>
          </Pressable>
          {more ? <FadeIn>{rest.map((p, i) => <Text key={i} style={{ fontSize: type.body, lineHeight: 24, color: k.quiet, marginBottom: space.s }}>{p}</Text>)}</FadeIn> : null}
        </View>
      ) : null}
      {b.chips?.length ? <Chips items={b.chips} go={go} tone={tone} /> : null}
    </View>
  );
}

function Chips({ items, go, tone }: { items: Array<{ label: string; href: string }>; go: Go; tone?: Tone }) {
  const { c } = useTheme();
  const k = useInk(tone);
  const [all, setAll] = useState(false);
  const list = all ? items : items.slice(0, 8);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {list.map((x) => (
        <Pressy key={x.href} label={x.label} role="link" onPress={() => go(x.href)} style={{ maxWidth: '100%' }}>
          <View style={{ minHeight: HIT, paddingVertical: space.s, paddingHorizontal: space.m, justifyContent: 'center', backgroundColor: k.dark ? 'rgba(255,255,255,0.1)' : c.surface }}><Text style={{ fontSize: type.small, fontWeight: '600', color: k.text }}>{x.label} →</Text></View>
        </Pressy>
      ))}
      {items.length > 10 && !all ? <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.m }}><Text style={{ fontSize: type.small, fontWeight: '700', color: k.accent }}>All {items.length}</Text></Pressable> : null}
    </View>
  );
}

function Tbl({ head, rows, tone }: { head: string[]; rows: string[][]; tone?: Tone }) {
  const { c } = useTheme();
  const k = useInk(tone);
  const wide = Math.max(head.length, ...rows.map((r) => r.length)) > 3;
  const body = (
    <View style={{ minWidth: wide ? 520 : undefined, backgroundColor: k.card, borderRadius: radius.inner, borderWidth: 1, borderColor: k.line, padding: space.m }}>
      {head.length ? <View style={{ flexDirection: 'row', gap: space.s, paddingBottom: space.s }}>{head.map((h, i) => <Text key={i} style={{ flex: 1, fontSize: type.small, fontWeight: '700', color: k.quiet }}>{h}</Text>)}</View> : null}
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.s, paddingVertical: space.s, borderTopWidth: i || head.length ? 1 : 0, borderTopColor: k.line, backgroundColor: i % 2 && !k.dark ? c.surface : 'transparent' }}>
          {r.map((cell, j) => <Text key={j} style={{ flex: 1, fontSize: type.body, color: k.text, fontWeight: j === 0 ? '600' : '400' }}>{cell}</Text>)}
        </View>
      ))}
    </View>
  );
  return wide ? <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false}>{body}</ScrollView> : body;
}

function Hero({ b }: { b: Extract<Block, { type: 'hero' }> }) {
  const { reduce } = useTheme();
  const zoom = useRef(new Animated.Value(reduce ? 1 : 1.06)).current;
  useEffect(() => { if (!reduce) Animated.timing(zoom, { toValue: 1, duration: 600, easing: ease, useNativeDriver: true }).start(); }, [reduce, zoom]);
  return (
    <View style={{ backgroundColor: BLACK, borderRadius: radius.outer, overflow: 'hidden', minHeight: b.image ? 300 : undefined, justifyContent: 'flex-end' }}>
      {b.image ? <Animated.Image accessibilityLabel={b.title} source={{ uri: b.image }} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ scale: zoom }] }} /> : null}
      {b.image ? <><View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,10,10,0.35)' }} /><View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '65%', backgroundColor: 'rgba(10,10,10,0.55)' }} /></> : null}
      <View style={{ padding: space.l, paddingVertical: space.xl, gap: space.s }}>
        {b.eyebrow ? <Text style={{ fontSize: type.small, fontWeight: '600', letterSpacing: 2, textTransform: 'uppercase', color: GOLD }}>{b.eyebrow}</Text> : null}
        <Text accessibilityRole="header" style={{ fontSize: type.display, fontWeight: '800', lineHeight: 40, color: '#FFFFFF' }}>{b.title}</Text>
        {b.sub ? <Text style={{ fontSize: type.h3, lineHeight: 25, color: 'rgba(255,255,255,0.8)' }}>{b.sub}</Text> : null}
      </View>
    </View>
  );
}

function One({ b, go }: { b: Block; go: Go }) {
  const { c } = useTheme(); const { columns } = useWide();
  const k = useInk(b.tone);
  switch (b.type) {
    case 'breadcrumb':
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }} accessibilityLabel="Breadcrumb">
          {b.items.map((it, i) => (
            <Pressable key={i} disabled={!it.href} onPress={() => { if (it.href) go(it.href); }} accessibilityRole={it.href ? 'link' : 'text'} style={{ minHeight: HIT, minWidth: HIT, justifyContent: 'center' }}>
              <Text style={{ fontSize: type.small, color: c.text2 }}><Text style={it.href ? { color: c.accentInk, textDecorationLine: 'underline' } : undefined}>{it.label}</Text>{i < b.items.length - 1 ? ' /' : ''}</Text>
            </Pressable>
          ))}
        </View>
      );
    case 'hero': return <Hero b={b} />;
    case 'eyebrow': return <Text style={{ fontSize: type.small, fontWeight: '600', letterSpacing: 2, textTransform: 'uppercase', color: k.accent }}>{b.text}</Text>;
    case 'heading': return b.level === 2 ? <Text accessibilityRole="header" style={{ fontSize: type.h1, fontWeight: '800', color: k.text }}>{b.text}</Text> : <Text accessibilityRole="header" style={{ fontSize: type.h3, fontWeight: '700', color: k.text }}>{b.text}</Text>;
    case 'paragraph': return <Runs runs={b.runs} go={go} tone={b.tone} />;
    case 'list':
      return (
        <View style={{ gap: space.s }}>
          {b.items.map((it, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: space.s }}>
              <Text style={{ width: 24, fontSize: type.body, lineHeight: 24, color: k.accent, fontWeight: '700' }}>{b.ordered ? `${i + 1}.` : '•'}</Text>
              <View style={{ flex: 1 }}><Runs runs={it} go={go} tone={b.tone} /></View>
            </View>
          ))}
        </View>
      );
    case 'image': return <Photo uri={b.src} alt={b.alt || 'Photo'} ratio={b.ratio ?? 4 / 3} />;
    case 'table': return <Tbl head={b.head} rows={b.rows} tone={b.tone} />;
    case 'faq': return <Accordion items={b.items} go={go} tone={b.tone} />;
    case 'link-cards':
      return (
        <View style={{ gap: space.m }}>
          {b.cards.map((x, i) => (
            <Reveal key={i} i={i}>
              <Pressy label={x.title} role="link" onPress={() => go(x.href)}>
                <View style={{ backgroundColor: k.card, borderWidth: 1, borderColor: k.line, borderRadius: radius.outer, padding: space.m, gap: space.s }}>
                  {x.image ? <Photo uri={x.image} alt={x.title} ratio={16 / 9} /> : null}
                  <Text style={{ fontSize: type.h3, fontWeight: '700', color: k.text }}>{x.title}</Text>
                  {x.text ? <Text style={{ fontSize: type.body, lineHeight: 24, color: k.quiet }}>{x.text}</Text> : null}
                  <Text style={{ fontSize: type.small, fontWeight: '700', color: k.accent }}>Open →</Text>
                </View>
              </Pressy>
            </Reveal>
          ))}
        </View>
      );
    case 'features':
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
          {b.items.map((it, i) => (
            <View key={i} style={{ width: b.tiles ? '46%' : columns > 1 ? '48%' : '100%', flexGrow: 1 }}><Reveal i={i}>
              <Pressy label={b.tiles && it.text ? `${it.title}, ${it.text}` : it.title} role={it.href ? 'link' : 'button'} disabled={!it.href} onPress={() => { if (it.href) go(it.href); }}>
                <View style={{ gap: space.s, ...(b.variant === 'card' ? { backgroundColor: k.card, borderWidth: 1, borderColor: k.line, borderRadius: radius.outer, padding: b.tiles ? space.m : space.l } : {}), ...(b.tiles ? { minHeight: 96, ...(it.href ? {} : { backgroundColor: 'transparent', borderStyle: 'dashed' as const }) } : {}) }}>
                  {b.tiles ? null : <IconTile name={it.icon} dark={k.dark || b.variant === 'plain'} />}
                  <Text accessibilityRole="header" style={{ fontSize: type.h3, fontWeight: '700', color: k.text }}>{it.title}</Text>
                  {it.text ? <Text style={{ fontSize: b.tiles ? type.small : type.body, lineHeight: b.tiles ? 20 : 24, color: k.quiet }}>{it.text}</Text> : null}
                </View>
              </Pressy>
            </Reveal></View>
          ))}
        </View>
      );
    case 'steps':
      return (
        <View style={{ gap: space.xl }}>
          {b.items.map((s, i) => (
            <Reveal key={i} i={i}>
              <View style={{ flexDirection: 'row', gap: space.l }}>
                <Text style={{ width: 52, fontSize: 56, lineHeight: 56, fontWeight: '800', color: k.dark ? 'rgba(255,255,255,0.18)' : c.line }}>{s.n}</Text>
                <View style={{ flex: 1, gap: space.xs, paddingTop: space.s }}>
                  <Text accessibilityRole="header" style={{ fontSize: type.h2, fontWeight: '700', color: k.text }}>{s.title}</Text>
                  {s.text ? <Text style={{ fontSize: type.body, lineHeight: 24, color: k.quiet }}>{s.text}</Text> : null}
                </View>
              </View>
            </Reveal>
          ))}
        </View>
      );
    case 'stats':
      return <View style={{ gap: space.m }}>{b.title ? <Text accessibilityRole="header" style={{ fontSize: type.small, fontWeight: '700', letterSpacing: 2, textTransform: 'uppercase', color: k.accent }}>{b.title}</Text> : null}<StatTiles items={b.items} tone={b.tone} /></View>;
    case 'board': return <BoardCard b={b.board} go={go} tone={b.tone} />;
    case 'ticker':
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.xl, rowGap: space.s }}>
          {b.items.map((t) => <Text key={t} style={{ fontSize: type.small, fontWeight: '600', letterSpacing: 1.5, textTransform: 'uppercase', color: k.quiet }}>{t}</Text>)}
        </View>
      );
    case 'dots':
      return <View accessibilityElementsHidden style={{ flexDirection: 'row', justifyContent: 'center', gap: 12, opacity: 0.4 }}>{[0, 1, 2].map((i) => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1, borderColor: c.text2 }} />)}</View>;
    case 'button': return <Btn label={b.label} href={b.href} style={b.style} go={go} tone={b.tone} />;
    case 'cta':
      return (
        <View style={{ gap: space.m }}>
          <Text accessibilityRole="header" style={{ fontSize: type.h1, fontWeight: '800', color: k.text }}>{b.title}</Text>
          {b.text ? <Text style={{ fontSize: type.body, lineHeight: 24, color: k.quiet }}>{b.text}</Text> : null}
          <Btn label={b.label} href={b.href} style={b.style ?? 'solid'} go={go} tone={b.tone} />
        </View>
      );
    case 'widget': return <Calculator data={b.data} go={go} />;
  }
}

/** Consecutive blocks on the same background share one full-width band, like the site's sections. */
export function PageBlocks({ blocks, go }: { blocks: Block[]; go: Go }) {
  const { c, dark } = useTheme();
  const bands: Array<{ tone?: Tone; items: Array<{ b: Block; i: number }> }> = [];
  blocks.forEach((b, i) => { const last = bands[bands.length - 1]; if (last && last.tone === b.tone) last.items.push({ b, i }); else bands.push({ tone: b.tone, items: [{ b, i }] }); });
  return (
    <View style={{ gap: space.l }}>
      {bands.map((band, n) => {
        const bg = band.tone === 'dark' ? BLACK : band.tone === 'paper' ? (dark ? c.surface : '#F8F7F5') : undefined;
        return (
          <View key={n} style={bg ? { backgroundColor: bg, marginHorizontal: -space.l, paddingHorizontal: space.l, paddingVertical: space.xl, gap: space.l } : { gap: space.l }}>
            {band.items.map(({ b, i }) => <Reveal key={i} i={i - band.items[0]!.i}><One b={b} go={go} /></Reveal>)}
          </View>
        );
      })}
    </View>
  );
}

