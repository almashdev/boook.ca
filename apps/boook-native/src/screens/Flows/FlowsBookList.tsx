import { torontoToday } from './logic';
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Empty, Enter, Field, H1, Note, P, Skeleton, useTheme, useWide, PullActionsList } from '../../ui';
import { space, type } from '../../theme';
import type { Card as Place, ListCard } from '../../api-flows';
import { flows, useGo } from './flowsApi';
import { DateField, FormModal, Pills, Tick, useLoad } from './parts';
import { CITIES, NO_FILTERS, SORTS, activeFilters, amenityOptions, closest, dayRange, filterListings, plural, tabsOf, type Filters } from './logic';
import { PlaceCard } from './PlaceCard';
import { RequestForm } from './RequestForm';

const whole = (t: string): number | null => { const n = t.replace(/\D/g, '').slice(0, 6); return n ? Number(n) : null; };
// /book: the marketplace. Same filters, order and cards as the site; Check availability opens the request form in a sheet.
// The home search opens it with dates, guests and a city already set.
export function FlowsBookList(p: { from?: string; to?: string; guests?: string; city?: string }) {
  const { c } = useTheme(); const { columns } = useWide();
  const go = useGo();
  const list = useLoad(() => flows.book());
  const site = useLoad(() => flows.site());
  const [from, setFrom] = useState(p.from ?? ''); const [to, setTo] = useState(p.to ?? '');
  const [f, setF] = useState<Filters>({ ...NO_FILTERS, guests: Math.max(1, Number(p.guests) || 1), city: CITIES.some((x) => x.value === p.city) ? p.city! : 'all' });
  const [more, setMore] = useState(false);
  const [taken, setTaken] = useState<{ key: string; slugs: Set<string>; error: string } | null>(null);
  const [q, setQ] = useState<string | null>(null);
  const [sel, setSel] = useState<Place | null>(null);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((x) => ({ ...x, [k]: v }));
  const today = torontoToday();
  const d = list.data, key = from && to > from ? `${from}/${to}` : '';
  useEffect(() => {
    if (!key) return;
    let live = true; const [a, b] = key.split('/') as [string, string];
    flows.takenBetween(a, b).then((r) => { if (live) setTaken({ key, slugs: new Set(r.ok ? r.data.taken : []), error: r.ok ? '' : 'The calendars could not be read, so places taken on these dates may still show.' }); });
    return () => { live = false; };
  }, [key]);
  const busy = useMemo(() => (taken && taken.key === key ? taken.slugs : new Set<string>()), [taken, key]);
  const rows = useMemo(() => {
    if (!d) return [];
    const base = filterListings(d.listings, f, busy), s = (q ?? '').trim().toLowerCase();
    return s ? base.filter((l) => `${l.title} ${l.location} ${l.description}`.toLowerCase().includes(s)) : base;
  }, [d, f, q, busy]);
  const near = d && !rows.length ? closest(d.listings, f, busy) : [];
  /** The button of a card: its own page when it has one, else the request form here. */
  const check = (l: ListCard) => () => { if (l.url) go(l.url); else setSel({ ...l, price_cents: l.price_cents ?? 0 }); };
  const n = activeFilters(f);
  const clear = () => { setQ(null); setF(NO_FILTERS); setFrom(''); setTo(''); };

  const header = (
    <View style={{ gap: space.m, paddingBottom: space.m }}>
      <H1>Book an experience</H1>
      <P quiet>Cars from CarmaCars.ca, and stays, boats and chauffeurs from local businesses across the GTA.</P>
      {d?.has_samples ? <P quiet>Listings marked Sample show the kind of listing we arrange. Ask about one and we match you with a real one.</P> : null}
      <Button kind="quiet" title="Saved places" onPress={() => go('/saved')} />
      {q !== null ? <Field label="Search places" value={q} onChangeText={setQ} autoFocus returnKeyType="search" /> : null}
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <DateField label="Check-in" value={from} min={today} onChange={(x) => { setFrom(x); if (to && to <= x) setTo(''); }} />
        <DateField label="Check-out" value={to} min={from || today} onChange={setTo} />
      </View>
      {key && taken?.key === key && taken.error ? <Note kind="warn">{taken.error}</Note> : null}
      {d ? <Pills label="Category" value={f.tab} onChange={(v) => set('tab', v)} options={tabsOf(d.listings, d.categories)} /> : null}
      <Pills label="City" value={f.city} onChange={(v) => set('city', v)} options={CITIES} />
      <Field label="Guests" value={String(f.guests)} keyboardType="number-pad" inputMode="numeric" onChangeText={(t) => set('guests', Math.max(1, whole(t) ?? 1))} />
      <Button kind="quiet" title={n ? `Filters and order (${n})` : 'Filters and order'} onPress={() => setMore(true)} />
      {d ? <Text accessibilityLiveRegion="polite" style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{`${plural(rows.length, 'place')}${key ? ` free ${dayRange(from, to)}` : ''}`}</Text> : null}
      {list.error && !d ? <Note kind="bad">{list.error.code === 'offline' ? 'You are offline. Pull down to try again.' : list.error.text}</Note> : null}
      {list.loading && !d ? <Skeleton lines={6} /> : null}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <PullActionsList<ListCard> columns={columns}
        data={d ? rows : []} keyExtractor={(l) => l.slug} contentContainerStyle={{ padding: space.l, gap: space.l }} header={header}
        actions={[{ id: 'filters', label: 'Clear filters' }, { id: 'dates', label: 'Send dates' }, { id: 'rewards', label: 'Rewards' }]}
        onAction={(id) => (id === 'filters' ? clear() : id === 'dates' ? go('/contact') : go('/rewards'))}
        hasSearch onSearch={() => setQ((x) => (x === null ? '' : null))} onRefresh={async () => { await Promise.all([list.load(), site.load()]); }}
        ListEmptyComponent={d ? (
          <View style={{ gap: space.l }}><Empty title="No place fits every filter." body="Clear the filters, or send us your dates and we will match you with a place." />
            <Button title="Clear the filters" onPress={clear} /><Button kind="quiet" title="Send us your dates" onPress={() => go('/contact')} />
            {near.length ? <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '700' }}>The closest matches</Text> : null}
            {near.map((l) => <PlaceCard key={l.slug} l={l} go={go} onCheck={check(l)} />)}</View>) : undefined}
        renderItem={({ item, index }) => <Enter i={index}><PlaceCard l={item} go={go} onCheck={check(item)} /></Enter>} />
      <FormModal open={more} onClose={() => setMore(false)} title="Filters and order" subtitle={plural(rows.length, 'place')}>
        <Pills label="Order" value={f.sort} onChange={(v) => set('sort', v)} options={SORTS} />
        <Pills label="Bedrooms" value={String(f.beds)} onChange={(v) => set('beds', Number(v))} options={['0', '1', '2', '3', '4'].map((x) => ({ value: x, label: x === '0' ? 'Any' : `${x} or more` }))} />
        <Field label="Lowest price ($)" value={f.min === null ? '' : String(f.min)} keyboardType="number-pad" inputMode="numeric" onChangeText={(t) => set('min', whole(t))} />
        <Field label="Highest price ($)" value={f.max === null ? '' : String(f.max)} keyboardType="number-pad" inputMode="numeric" onChangeText={(t) => set('max', whole(t))} />
        {d ? amenityOptions(d.listings).map((a) => <Tick key={a} on={f.am.includes(a)} onChange={(on) => set('am', on ? [...f.am, a] : f.am.filter((x) => x !== a))}>{a}</Tick>) : null}
        <Button title={`Show ${plural(rows.length, 'place')}`} onPress={() => setMore(false)} />
      </FormModal>
      <FormModal open={!!sel} onClose={() => setSel(null)} title={sel ? `Request ${sel.title}` : ''} subtitle={sel?.location}>
        {sel ? <RequestForm listing={sel} dateFrom={from} dateTo={to} guests={Math.min(f.guests, sel.max_guests)} replyPromise={site.data?.reply_promise ?? null} contactEmail={site.data?.contact_email ?? 'hello@boook.ca'} onDone={() => setSel(null)} /> : null}
      </FormModal>
    </View>
  );
}
