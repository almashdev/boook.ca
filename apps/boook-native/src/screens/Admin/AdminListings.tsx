import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { AdminProps } from './kit';
import { Badge, Button, ListPage, P, useTheme, Card } from './kit';
import { dollars, filterListings, LISTING_FILTERS, listingLead, when, type ListingFilter } from './logic';
import { Choose, Thumb } from '../../ui';
import { HIT, space } from '../../theme';

export function Listings({ api, go }: AdminProps) {
  const { c } = useTheme();
  const [f, setF] = useState<ListingFilter>('all');
  return (
    <ListPage title="Listings" searchable load={api.listings} emptyTitle="No listings yet" emptyBody="Add the first one."
      header={(rows) => <View style={{ gap: space.m }}><P quiet>{listingLead(rows)}</P><Button title="Add a listing" onPress={() => go('listing', 'new')} /></View>}
      controls={<Choose label="Show" value={f} options={LISTING_FILTERS.map((x): [ListingFilter, string] => [x.id as ListingFilter, x.label])} onChange={setF} />}
      build={(rows, q) => filterListings(rows, q, f).map((r) => ({ key: r.id, node: (
        <Pressable accessibilityRole="button" accessibilityLabel={r.title} style={{ minHeight: HIT }} onPress={() => go('listing', r.id)}>
          <Card>
            <Thumb uri={r.image} alt={r.title} />
            <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{r.title}</Text>
            <P quiet>{`${r.category}${r.city ? `, ${r.city}` : ''}, ${dollars(r.price_cents)} / ${r.price_unit}`}</P>
            <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}><Badge kind={r.status === 'live' ? 'ok' : 'accent'}>{r.status}</Badge>{r.is_sample ? <Badge kind="warn">Sample</Badge> : null}</View>
            <P quiet>{`Changed ${when(r.updated_at)}`}</P>
          </Card>
        </Pressable>) }))} />
  );
}
