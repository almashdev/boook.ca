import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Badge, Button, Card, Empty, Enter, Field, H1, Note, P, Photo, Skeleton, useTheme, useWide, PullActionsList } from '../../ui';
import { space, type } from '../../theme';
import type { Card as PlaceCard } from '../../api-flows';
import { flows, useGo } from './flowsApi';
import { DateField, FormModal, Pills, useLoad } from './parts';
import { CATEGORY, CITIES, dollars, filterListings, tabsOf, unitLabel } from './logic';
import { RequestForm } from './RequestForm';

// /book: the marketplace. Same filters, tabs and cards as the site; Check Availability opens the request form in a sheet.
export function FlowsBookList() {
  const { c } = useTheme(); const { columns } = useWide();
  const go = useGo();
  const list = useLoad(() => flows.book());
  const site = useLoad(() => flows.site());
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [tab, setTab] = useState('all'); const [city, setCity] = useState('all'); const [guests, setGuests] = useState(1);
  const [q, setQ] = useState<string | null>(null);
  const [sel, setSel] = useState<PlaceCard | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const d = list.data;
  const rows = useMemo(() => {
    if (!d) return [];
    const base = filterListings(d.listings, { tab, city, guests }), s = (q ?? '').trim().toLowerCase();
    return s ? base.filter((l) => `${l.title} ${l.location} ${l.description}`.toLowerCase().includes(s)) : base;
  }, [d, tab, city, guests, q]);

  const header = (
    <View style={{ gap: space.m, paddingBottom: space.m }}>
      <H1>Book an Experience</H1>
      <P quiet>Properties, vehicles, boats, clubs, and events across the GTA.</P>
      {d?.has_samples ? <P quiet>Listings marked Sample show the kind of place we arrange. Ask about one and we match you with a real one.</P> : null}
      {q !== null ? <Field label="Search places" value={q} onChangeText={setQ} autoFocus returnKeyType="search" /> : null}
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <DateField label="From" value={from} min={today} onChange={(x) => { setFrom(x); if (to && to <= x) setTo(''); }} />
        <DateField label="To" value={to} min={from || today} onChange={setTo} />
      </View>
      {d ? <Pills label="Category" value={tab} onChange={setTab} options={tabsOf(d.listings, d.categories)} /> : null}
      <Pills label="City" value={city} onChange={setCity} options={CITIES} />
      <Field label="Guests" value={String(guests)} keyboardType="number-pad" inputMode="numeric" onChangeText={(t) => setGuests(Math.max(1, Number(t.replace(/\D/g, '')) || 1))} />
      {list.error && !d ? <Note kind="bad">{list.error.code === 'offline' ? 'You are offline. Pull down to try again.' : list.error.text}</Note> : null}
      {list.loading && !d ? <Skeleton lines={6} /> : null}
    </View>
  );
  const clear = () => { setQ(null); setTab('all'); setCity('all'); setGuests(1); setFrom(''); setTo(''); };
  return (
    <View style={{ flex: 1 }}>
      <PullActionsList<PlaceCard> columns={columns}
        data={d ? rows : []} keyExtractor={(l) => l.slug} contentContainerStyle={{ padding: space.l, gap: space.l }} header={header}
        actions={[{ id: 'filters', label: 'Clear filters' }, { id: 'dates', label: 'Send dates' }, { id: 'rewards', label: 'Rewards' }]}
        onAction={(id) => (id === 'filters' ? clear() : id === 'dates' ? go('/contact') : go('/rewards'))}
        hasSearch onSearch={() => setQ((x) => (x === null ? '' : null))} onRefresh={async () => { await Promise.all([list.load(), site.load()]); }}
        ListEmptyComponent={d ? (
          <View style={{ gap: space.m }}><Empty title="Tell us what you are looking for." body="Widen the filters, or send us your dates and we will match you with a place." /><Button title="Send us your dates" onPress={() => go('/contact')} /></View>) : null}
        renderItem={({ item, index }) => (
          <Enter i={index}>
            <Card>
              <Pressable accessibilityRole="link" accessibilityLabel={item.title} onPress={() => go(`/book/${item.slug}`)} style={{ gap: space.m }}>
              <Photo uri={item.images[0] ?? null} alt={item.title} ratio={16 / 9} />
              <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
                <Badge>{CATEGORY[item.category] ?? item.category}</Badge>
                {item.is_sample ? <Badge kind="warn">Sample listing</Badge> : null}
              </View>
              <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{item.title}</Text>
              <Text style={{ color: c.text2, fontSize: type.small }}>{item.location}</Text>
              <Text numberOfLines={2} style={{ color: c.text2, fontSize: 15 }}>{item.description}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{dollars(item.price_cents)}<Text style={{ fontWeight: '400', color: c.text2 }}>{` / ${unitLabel(item.price_unit)}`}</Text></Text>
                <Badge kind={item.available ? 'ok' : 'warn'}>{item.available ? 'Available' : 'Inquire'}</Badge>
              </View>
              </Pressable>
              <Button title="Check Availability" onPress={() => setSel(item)} />
            </Card>
          </Enter>)} />
      <FormModal open={!!sel} onClose={() => setSel(null)} title={sel ? `Request ${sel.title}` : ''} subtitle={sel?.location}>
        {sel ? <RequestForm listing={sel} dateFrom={from} dateTo={to} guests={Math.min(guests, sel.max_guests)} replyPromise={site.data?.reply_promise ?? null} contactEmail={site.data?.contact_email ?? 'hello@boook.ca'} onDone={() => setSel(null)} /> : null}
      </FormModal>
    </View>
  );
}
