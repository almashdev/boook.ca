import { useState } from 'react';
import { FlatList, Share, Text, useWindowDimensions, View } from 'react-native';
import { Badge, Button, Card, H1, H2, P, Photo, Screen, useTheme } from '../../ui';
import { space, SITE } from '../../theme';
import { useGo } from './flowsApi';
import { flows } from './flowsApi';
import { Callout, Chips, Fact, Loaded, Section, LineButtons, useLoad } from './parts';
import { RequestForm } from './RequestForm';
import { dollars, listingFacts, plural, reviewByline, unitLabel } from './logic';

// /book/[slug]: gallery, the details, nights already taken, reviews, and the request form, exactly as the site's page.
export function FlowsBookDetail({ slug }: { slug: string }) {
  const { c } = useTheme();
  const go = useGo();
  const { width } = useWindowDimensions();
  const s = useLoad(() => flows.listing(slug), [slug]);
  const [at, setAt] = useState(0);
  return (
    <Loaded s={s} lines={8}>{(l) => (
      <Screen>
        {l.is_sample ? <Callout title="Sample listing.">This shows the kind of place we arrange, with a stock photo. Ask about it and we match you with a real place like it.</Callout> : null}
        {l.images.length > 0 ? (
          <View style={{ gap: space.s }}>
            <FlatList data={l.images.slice(0, 7)} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyExtractor={(u) => u} style={{ marginHorizontal: -space.l }}
              onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / width))}
              renderItem={({ item, index }) => <View style={{ width, paddingHorizontal: space.l }}><Photo uri={item} alt={index === 0 ? (l.is_sample ? `${l.title}, sample photo` : l.title) : `${l.title}, photo ${index + 1}`} ratio={16 / 9} /></View>} />
            {l.images.length > 1 ? <Text accessibilityLiveRegion="polite" style={{ color: c.text2, textAlign: 'center' }}>{`Photo ${at + 1} of ${Math.min(l.images.length, 7)}`}</Text> : null}
          </View>) : null}
        <H1>{l.title}</H1>
        <P quiet>{l.location}</P>
        <Text style={{ color: c.text, fontSize: 17, lineHeight: 25 }}>{l.description}</Text>
        {l.search_copy ? <P>{l.search_copy}</P> : null}
        <Section title="The details"><Card>{listingFacts(l).map(([k, v]) => <Fact key={k} k={k} v={v} />)}</Card></Section>
        {l.amenities.length > 0 ? <Section title="Amenities"><Chips items={l.amenities} /></Section> : null}
        {l.house_rules ? <Section title="House rules"><P>{l.house_rules}</P></Section> : null}
        {(l.taken?.length ?? 0) > 0 ? <Section title="Nights already taken">{l.taken!.slice(0, 12).map(([a, b]) => <P key={a + b}>{`${a} to ${b} (the check-out day is free)`}</P>)}</Section> : null}
        {l.reviews && l.reviews.count > 0 ? (
          <Section title="Guest reviews">
            <P>{`${Number(l.reviews.average).toFixed(1)} of 5 from ${plural(l.reviews.count, 'review')}.`}</P>
            {l.reviews.items.map((r) => (
              <Card key={r.at}>
                <Text style={{ color: c.text, fontWeight: '600', fontSize: 16 }}>{`${r.rating} of 5 `}<Text style={{ fontWeight: '400', color: c.text2 }}>{reviewByline(r)}</Text></Text>
                {r.body ? <P>{r.body}</P> : null}
                {r.reply ? <Callout>{`Reply from BOOOK: ${r.reply}`}</Callout> : null}
              </Card>))}
          </Section>) : null}
        {l.place_links.length > 0 ? <Section title="More like this">{l.place_links.map((p) => <Button key={p.path} kind="quiet" title={p.title} onPress={() => go(p.path)} />)}</Section> : null}
        <Card>
          <Text style={{ color: c.text, fontSize: 24, fontWeight: '700' }}>{dollars(l.price_cents)}<Text style={{ fontSize: 16, fontWeight: '400', color: c.text2 }}>{` / ${unitLabel(l.price_unit)}`}</Text></Text>
          <P quiet>{l.is_sample ? 'Typical price for a place like this' : 'Send a request. Nothing is charged at this step.'}</P>
          {l.is_sample ? <Badge kind="warn">Sample listing</Badge> : null}
        </Card>
        <RequestForm listing={l} replyPromise={l.reply_promise} contactEmail={l.contact_email} />
        <LineButtons phone={l.phone} />
        <Button kind="quiet" title="Share this place" onPress={() => Share.share({ message: `${l.title}: ${SITE}/book/${l.slug}` })} />
        {l.add_ons ? (
          <Card>
            <H2>Add more to your stay</H2>
            <P>Car rentals, boat and jet ski rentals, tickets and chauffeur service.</P>
            <Button kind="quiet" title="Open the page for cars, boats, tickets and chauffeur" onPress={() => go(`/q/${l.slug}`)} />
          </Card>) : null}
      </Screen>)}
    </Loaded>
  );
}
