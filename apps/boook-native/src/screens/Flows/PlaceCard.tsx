import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Badge, Button, Card, Note, Photo, useTheme } from '../../ui';
import { HIT, space, type } from '../../theme';
import type { Card as Place } from '../../api-flows';
import { CATEGORY, dollars, plural, unitLabel } from './logic';
import { toggleSaved, useSaved } from './saved';

/** The heart: keeps a place in Saved places, or takes it out. */
export function Heart({ slug, title, words }: { slug: string; title: string; words?: boolean }) {
  const { c } = useTheme();
  const on = useSaved().includes(slug);
  const [error, setError] = useState('');
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={on ? `Remove ${title} from saved places` : `Save ${title}`} onPress={() => { toggleSaved(slug).then((e) => setError(e ?? '')); }}
        style={{ minWidth: HIT, minHeight: HIT, flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center', paddingHorizontal: words ? space.l : 0, borderWidth: words ? 1 : 0, borderColor: c.line }}>
        <Text style={{ fontSize: 26, color: on ? c.accentInk : c.text }}>{on ? '\u2665' : '\u2661'}</Text>
        {words ? <Text style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>{on ? 'Saved' : 'Save'}</Text> : null}
      </Pressable>
      {error ? <Note kind="bad">{error}</Note> : null}
    </View>
  );
}

/** One place on the marketplace, among similar places and in the closest matches. */
export function PlaceCard({ l, go, onCheck }: { l: Place; go: (path: string) => void; onCheck?: () => void }) {
  const { c } = useTheme();
  const size = [l.bedrooms === 0 ? 'Studio' : l.bedrooms ? plural(l.bedrooms, 'bedroom') : '', `up to ${plural(l.max_guests, 'guest')}`].filter(Boolean).join(', ');
  const open = () => go(`/book/${l.slug}`);
  return (
    <Card>
      {/* the heart and the button stay outside the link: inside it a screen reader could not reach them */}
      <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={open}><Photo uri={l.images[0] ?? null} alt={l.title} ratio={16 / 9} /></Pressable>
      <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Badge>{CATEGORY[l.category] ?? l.category}</Badge>{l.is_sample ? <Badge kind="warn">Sample listing</Badge> : null}</View>
        <Heart slug={l.slug} title={l.title} />
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel={l.title} onPress={open} style={{ gap: space.m }}>
      <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{l.title}</Text>
      <Text style={{ color: c.text2, fontSize: type.small }}>{`${l.location} · ${size}`}</Text>
      <Text numberOfLines={2} style={{ color: c.text2, fontSize: 15 }}>{l.description}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{dollars(l.price_cents)}<Text style={{ fontWeight: '400', color: c.text2 }}>{` / ${unitLabel(l.price_unit)}`}</Text></Text>
        <Badge kind={l.available ? 'ok' : 'warn'}>{l.available ? 'Available' : 'Inquire'}</Badge>
      </View>
      </Pressable>
      {onCheck ? <Button title="Check availability" onPress={onCheck} /> : null}
    </Card>
  );
}
