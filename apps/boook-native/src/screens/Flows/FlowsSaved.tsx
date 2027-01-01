import { ScrollView, Share, Text, View } from 'react-native';
import { Badge, Button, Empty, H1, P, Photo, Screen, useTheme } from '../../ui';
import { SITE, space, type } from '../../theme';
import type { Card } from '../../api-flows';
import { flows, useGo } from './flowsApi';
import { Loaded, useLoad } from './parts';
import { compareRows, plural, savedList } from './logic';
import { toggleSaved, useSaved, useSavedOnAccount } from './saved';

const COL = 170, HEAD = 108;
// /saved: the saved places side by side, and the list as a link. Opened from a link someone sent (?s=), it shows theirs.
export function FlowsSaved({ s }: { s?: string }) {
  const { c } = useTheme();
  const go = useGo();
  const mine = useSaved(), kept = useSavedOnAccount(), shared = s ? savedList(s.split(',')) : null, slugs = shared ?? mine;
  const load = useLoad(() => (slugs.length ? flows.savedCards(slugs) : Promise.resolve({ ok: true as const, data: { cards: [] as Card[] } })), [slugs.join(',')]);
  return (
    <Loaded s={load}>{(d) => {
      const cards = d.cards.filter((x) => slugs.includes(x.slug)), rows = compareRows(cards), fresh = cards.filter((x) => !mine.includes(x.slug));
      if (!cards.length) return (
        <Screen><H1>Saved places</H1>
          <Empty title={shared ? 'These places are no longer listed.' : 'Nothing saved yet.'} body="Press the heart on any place to keep it here. Then compare them side by side and send the list to the people you travel with." />
          <Button title="Browse places" onPress={() => go('/book')} /></Screen>);
      return (
        <Screen>
          <H1>{shared ? 'Places someone sent you' : 'Saved places'}</H1>
          <P quiet>{`${plural(cards.length, 'place')}${cards.length > 1 ? '. Swipe sideways to see every place.' : '.'}`}</P>
          <Button kind="quiet" title="Share this list" onPress={() => { Share.share({ message: `Places on BOOOK: ${SITE}/saved?s=${cards.map((x) => x.slug).join(',')}` }).catch(() => {}); }} />
          {shared && fresh.length ? <Button title={fresh.length === 1 ? 'Save it' : `Save all ${fresh.length}`} onPress={async () => { for (const x of [...fresh].reverse()) await toggleSaved(x.slug); }} /> : null}
          <ScrollView keyboardShouldPersistTaps="handled" horizontal style={{ borderWidth: 1, borderColor: c.line }}>
            <View>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ width: HEAD }} />
                {cards.map((x) => (
                  <View key={x.slug} style={{ width: COL, padding: space.s, gap: space.s, borderLeftWidth: 1, borderLeftColor: c.line }}>
                    <Photo uri={x.images[0] ?? null} alt={x.title} ratio={16 / 9} />
                    {x.is_sample ? <Badge kind="warn">Sample listing</Badge> : null}
                    <Text accessibilityRole="header" style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>{x.title}</Text>
                    <Button kind="quiet" title="Open" onPress={() => go(`/book/${x.slug}`)} />
                    {shared ? null : <Button kind="quiet" title="Remove" onPress={() => { void toggleSaved(x.slug); }} />}
                  </View>))}
              </View>
              {rows.map(([k, cells]) => (
                <View key={k} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.line }}>
                  <Text style={{ width: HEAD, padding: space.s, color: c.text, fontSize: type.small, fontWeight: '600' }}>{k}</Text>
                  {cells.map((v, i) => <Text key={cards[i]!.slug} accessibilityLabel={`${cards[i]!.title}, ${k}: ${v}`} style={{ width: COL, padding: space.s, borderLeftWidth: 1, borderLeftColor: c.line, fontSize: 15, color: v === 'Not listed' ? c.text2 : c.text }}>{v}</Text>)}
                </View>))}
            </View>
          </ScrollView>
          {shared ? null : <P quiet>{kept ? 'Your list is kept on your account.' : 'Sign in and your list is kept on your account.'}</P>}
        </Screen>);
    }}</Loaded>
  );
}
