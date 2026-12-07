import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Badge, Button, Card, H2, P, Photo, Reveal, useTheme } from '../../ui';
import { HIT, radius, space, type } from '../../theme';
import type { Block, Run } from '../../api-content';

// Draws a PageDoc's blocks natively: the site's words, images, lists, tables and questions, each block fading in.
type Go = (href: string) => void;

function Runs({ runs, go, quiet }: { runs: Run[]; go: Go; quiet?: boolean }) {
  const { c } = useTheme();
  return (
    <Text style={{ fontSize: type.body, lineHeight: 24, color: quiet ? c.text2 : c.text }}>
      {runs.map((r, i) => r.href
        ? <Text key={i} accessibilityRole="link" onPress={() => go(r.href!)} style={{ color: c.accentInk, textDecorationLine: 'underline' }}>{r.t}</Text>
        : <Text key={i}>{r.t}</Text>)}
    </Text>
  );
}

function Faq({ items, go }: { items: Array<{ q: string; a: Run[] }>; go: Go }) {
  const { c } = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <View style={{ gap: space.s }}>
      {items.map((it, i) => (
        <Card key={i}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === i }} accessibilityLabel={it.q} onPress={() => setOpen(open === i ? null : i)} style={{ minHeight: HIT, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Text style={{ flex: 1, fontSize: type.h3, fontWeight: '600', color: c.text }}>{it.q}</Text>
            <Text style={{ fontSize: type.h2, color: c.accentInk }}>{open === i ? '-' : '+'}</Text>
          </Pressable>
          {open === i ? <Runs runs={it.a} go={go} quiet /> : null}
        </Card>
      ))}
    </View>
  );
}

function One({ b, go }: { b: Block; go: Go }) {
  const { c } = useTheme();
  switch (b.type) {
    case 'breadcrumb':
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }} accessibilityLabel="Breadcrumb">
          {b.items.map((it, i) => (
            <Text key={i} onPress={it.href ? () => go(it.href!) : undefined} accessibilityRole={it.href ? 'link' : 'text'} style={{ fontSize: type.small, color: it.href ? c.accentInk : c.text2 }}>{it.label}{i < b.items.length - 1 ? ' /' : ''}</Text>
          ))}
        </View>
      );
    case 'hero':
      return (
        <View style={{ backgroundColor: c.ink, borderRadius: radius.outer, overflow: 'hidden', gap: space.m }}>
          {b.image ? <Photo uri={b.image} alt={b.title} ratio={16 / 10} /> : null}
          <View style={{ padding: space.l, gap: space.s }}>
            <Text accessibilityRole="header" style={{ fontSize: type.display, fontWeight: '800', lineHeight: 40, color: c.onInk }}>{b.title}</Text>
            {b.sub ? <Text style={{ fontSize: type.h3, lineHeight: 24, color: c.onInk, opacity: 0.8 }}>{b.sub}</Text> : null}
          </View>
        </View>
      );
    case 'heading': return b.level === 2 ? <H2>{b.text}</H2> : <Text accessibilityRole="header" style={{ fontSize: type.h3, fontWeight: '600', color: c.text }}>{b.text}</Text>;
    case 'paragraph': return <Runs runs={b.runs} go={go} />;
    case 'list':
      return (
        <View style={{ gap: space.s }}>
          {b.items.map((it, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: space.s }}>
              <Text style={{ width: 24, fontSize: type.body, lineHeight: 24, color: c.accentInk }}>{b.ordered ? `${i + 1}.` : '•'}</Text>
              <View style={{ flex: 1 }}><Runs runs={it} go={go} /></View>
            </View>
          ))}
        </View>
      );
    case 'image': return <Photo uri={b.src} alt={b.alt || 'Photo'} ratio={4 / 3} />;
    case 'table':
      return (
        <Card>
          {b.head.length ? <View style={{ flexDirection: 'row', gap: space.s }}>{b.head.map((h, i) => <Text key={i} style={{ flex: 1, fontSize: type.small, fontWeight: '700', color: c.text2 }}>{h}</Text>)}</View> : null}
          {b.rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: space.s, paddingTop: space.s, borderTopWidth: i || b.head.length ? 1 : 0, borderTopColor: c.line }}>
              {r.map((cell, j) => <Text key={j} style={{ flex: 1, fontSize: type.body, color: c.text, fontWeight: j === 0 ? '600' : '400' }}>{cell}</Text>)}
            </View>
          ))}
        </Card>
      );
    case 'faq': return <Faq items={b.items} go={go} />;
    case 'link-cards':
      return (
        <View style={{ gap: space.m }}>
          {b.cards.map((k, i) => (
            <Pressable key={i} accessibilityRole="link" accessibilityLabel={k.title} onPress={() => go(k.href)} style={{ minHeight: HIT }}>
              <Card>
                {k.image ? <Photo uri={k.image} alt={k.title} ratio={16 / 9} /> : null}
                <Text style={{ fontSize: type.h3, fontWeight: '700', color: c.text }}>{k.title}</Text>
                {k.text ? <P quiet>{k.text}</P> : null}
                <Badge>Open</Badge>
              </Card>
            </Pressable>
          ))}
        </View>
      );
    case 'cta':
      return (
        <View style={{ backgroundColor: c.ink, borderRadius: radius.outer, padding: space.l, gap: space.m }}>
          <Text accessibilityRole="header" style={{ fontSize: type.h1, fontWeight: '700', color: c.onInk }}>{b.title}</Text>
          {b.text ? <Text style={{ fontSize: type.body, color: c.onInk, opacity: 0.7 }}>{b.text}</Text> : null}
          <Button kind="accent" title={b.label} onPress={() => go(b.href)} />
        </View>
      );
  }
}

export function PageBlocks({ blocks, go }: { blocks: Block[]; go: Go }) {
  return <View style={{ gap: space.l }}>{blocks.map((b, i) => <Reveal key={i} i={i}><One b={b} go={go} /></Reveal>)}</View>;
}
