import { Text, View } from 'react-native';
import { AskSpot, Badge, Button, Card, H1, H2, P, Screen, useTheme } from '../../ui';
import { space, SITE } from '../../theme';
import { useGo } from './flowsApi';
import { flows } from './flowsApi';
import { Callout, Chips, Fact, Loaded, Section, ShareButton, StepList, LineButtons, useLoad } from './parts';
import { PhotoGallery } from './PhotoGallery';
import { Heart, PlaceCard } from './PlaceCard';
import { useLook } from './leads';
import { RequestForm } from './RequestForm';
import { dollars, listingFacts, plural, reviewByline, unitLabel } from './logic';

// /book/[slug]: gallery, the details, what is included, good to know, reviews, the request form (its calendar marks the taken
// nights), who you rent from, how booking works and similar places, as on the site's page.
function Know({ title, children }: { title: string; children: string }) {
  const { c } = useTheme();
  return <View style={{ gap: space.xs }}><Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{title}</Text><P>{children}</P></View>;
}
export function FlowsBookDetail({ slug }: { slug: string }) {
  const { c } = useTheme();
  const go = useGo();
  const s = useLoad(() => flows.listing(slug), [slug]);
  useLook(`/book/${slug}`);
  return (
    <Loaded s={s} lines={8}>{(l) => (
      <Screen ask={{ title: `${dollars(l.price_cents)} / ${unitLabel(l.price_unit)}`, sub: 'Pick your dates', label: l.is_sample ? 'Ask about it' : 'Ask for dates' }}>
        {l.is_sample ? <Callout title="Sample listing." text="This shows the kind of listing we arrange, with a stock photo. Ask about it and we match you with a real one like it." /> : null}
        {l.images.length > 0 ? (
          <PhotoGallery urls={l.images} alt={(i) => (i ? `${l.title}, photo ${i + 1}` : l.is_sample ? `${l.title}, sample photo` : l.title)} about={`/book/${l.slug}`} />) : null}
        <H1>{l.title}</H1>
        <P quiet>{l.location}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}><Heart slug={l.slug} title={l.title} words />
          <ShareButton label="Share this place" title={l.title} url={`${SITE}/book/${l.slug}`} /></View>
        <Card>
          <Text style={{ color: c.text, fontSize: 24, fontWeight: '700' }}>{dollars(l.price_cents)}<Text style={{ fontSize: 16, fontWeight: '400', color: c.text2 }}>{` / ${unitLabel(l.price_unit)}`}</Text></Text>
          <P quiet>{l.is_sample ? 'Typical price for one like this' : 'Send a request. Nothing is charged at this step.'}</P>
          {l.is_sample ? <Badge kind="warn">Sample listing</Badge> : null}
        </Card>
        <Text style={{ color: c.text, fontSize: 17, lineHeight: 25 }}>{l.description}</Text>
        {l.search_copy ? <P>{l.search_copy}</P> : null}
        <Section title="The details"><Card>{listingFacts(l).map(([k, v]) => <Fact key={k} k={k} v={v} />)}</Card></Section>
        {l.amenities.length > 0 ? <Section title="What is included"><Chips items={l.amenities} /></Section> : null}
        {l.category === 'property' || l.house_rules ? (
          <Section title="Good to know">
            {l.category === 'property' && !l.is_sample ? <Know title="What you pay">{`The nights${l.cleaning_fee_cents ? `, one cleaning fee of ${dollars(l.cleaning_fee_cents)}` : ''} and the taxes. Pick your dates and the full price shows before you send anything.`}</Know> : null}
            {l.house_rules ? <Know title="House rules">{l.house_rules}</Know> : null}
            {l.cancel ? <><Know title="If you cancel">{l.cancel}</Know><Button kind="quiet" title="How cancelling works" onPress={() => go('/cancellation-policy')} /></> : null}
            {l.category === 'property' ? <Know title="Before check-in">We hold a refundable damage deposit on your card and check the photo ID of the guest who booked.</Know> : null}
          </Section>) : null}
        {l.reviews && l.reviews.count > 0 ? (
          <Section title="Guest reviews">
            <P>{`${Number(l.reviews.average).toFixed(1)} of 5 from ${plural(l.reviews.count, 'review')}.`}</P>
            {l.reviews.items.map((r) => (
              <Card key={r.at}>
                <Text style={{ color: c.text, fontWeight: '600', fontSize: 16 }}>{`${r.rating} of 5 `}<Text style={{ fontWeight: '400', color: c.text2 }}>{reviewByline(r)}</Text></Text>
                {r.body ? <P>{r.body}</P> : null}
                {r.reply ? <Callout text={`Reply from BOOOK: ${r.reply}`} /> : null}
              </Card>))}
          </Section>) : null}
        {l.place_links.length > 0 ? <Section title="More like this">{l.place_links.map((p) => <Button key={p.path} kind="quiet" title={p.title} onPress={() => go(p.path)} />)}</Section> : null}
        <Section title="Who you rent from"><Card>{l.host.map(([k, v]) => <Fact key={k} k={k} v={v} />)}</Card></Section>
        <Section title="How booking works"><StepList items={l.steps} /><Button kind="quiet" title="See every step" onPress={() => go('/how-it-works')} /></Section>
        <AskSpot><H2>{l.is_sample ? 'Ask about it' : 'Ask for your dates'}</H2>
        <RequestForm listing={l} replyPromise={l.reply_promise} contactEmail={l.contact_email} /></AskSpot>
        <LineButtons phone={l.phone} />
        {l.add_ons ? (
          <Card>
            <H2>Add more to your stay</H2>
            <P>Car rentals, boat and jet ski rentals and chauffeur service.</P>
            <Button kind="quiet" title="Open the page for cars, boats, jet skis and chauffeurs" onPress={() => go(`/q/${l.slug}`)} />
          </Card>) : null}
        {l.similar?.length ? <Section title="You may also like">{l.similar.map((x) => <PlaceCard key={x.slug} l={x} go={go} />)}</Section> : null}
      </Screen>)}
    </Loaded>
  );
}
