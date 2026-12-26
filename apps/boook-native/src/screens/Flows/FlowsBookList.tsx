import { useEffect, useState } from 'react';
import { useSavedReload } from '@almash/kit/native-app/saved-files';
import { View } from 'react-native';
import { change, type BrowseState } from '@almash/kit/browse';
import { BrowseFilters } from '@almash/kit/native-app/Browse';
import { Button, Empty, Enter, H1, H2, Note, P, PullActionsList, Skeleton, useWide } from '../../ui';
import { space } from '../../theme';
import type { BookList, Card as Place, ListCard } from '../../api-flows';
import { flows, useGo } from './flowsApi';
import { DateField, FormModal, useLoad } from './parts';
import { GameOffer } from './FlowsGame';
import { PlaceCard } from './PlaceCard';
import { RequestForm } from './RequestForm';

// /book: the one list of cars, boats, jet skis, stays and chauffeurs, with the site's filters, counts and order. The home search
// and the menu open it with a category, dates and people already set. The next page is added under the last card.
export function FlowsBookList(p: Record<string, string | undefined>) {
  const { columns } = useWide(), go = useGo();
  const site = useLoad(() => flows.site());
  const [want, setWant] = useState<BrowseState>(() => change({}, Object.fromEntries(['type', 'where', 'town', 'from', 'to', 'guests'].map((k) => [k, typeof p[k] === 'string' && !(k === 'guests' && p[k] === '1') ? p[k] : '']))));
  const [d, setD] = useState<BookList | null>(null), [cards, setCards] = useState<ListCard[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(true), [sel, setSel] = useState<Place | null>(null);
  const take = (r: Awaited<ReturnType<typeof flows.book>>) => {
    setBusy(false);
    if (!r.ok) { setError(r.code === 'offline' ? 'You are offline. Pull down to try again.' : r.error); return; }
    setError(''); setD(r.data);
    setCards((x) => (r.data.page > 1 ? [...x, ...r.data.cards.filter((c) => !x.some((o) => o.slug === c.slug))] : r.data.cards));
  };
  useEffect(() => { let on = true; void flows.book(want).then((r) => { if (on) take(r); }); return () => { on = false; }; }, [want]);
  useSavedReload(true, async () => { if (!want.page) take(await flows.book(want)); });
  const refresh = async () => { if (want.page) { setBusy(true); setWant(change(want, {})); } else take(await flows.book(want)); };
  /** The button of a card: its own page when it has one, else the request form here. */
  const check = (l: ListCard) => () => { if (l.url) go(l.url); else setSel({ ...l, price_cents: l.price_cents ?? 0 }); };
  const card = (l: ListCard) => <PlaceCard l={l} go={go} onCheck={check(l)} />;
  const header = (
    <View style={{ gap: space.m, paddingBottom: space.m }}>
      <H1>Everything you can book</H1>
      <P quiet>Cars, boats, jet skis, small stays and chauffeurs in one list. Cars are booked on CarmaCars.ca.</P>
      <Button kind="quiet" title="Saved places" onPress={() => go('/saved')} />
      {d ? <BrowseFilters filters={d.filters} state={want} onState={(s) => { setBusy(true); setWant(s); }} sorts={d.sorts} total={d.total} noun={d.noun} busy={busy} note={want.from && want.to && d.taken ? `${d.taken.toLocaleString('en-CA')} left out: taken or closed on your dates.` : undefined} date={(x) => <DateField key={x.label} {...x} />} /> : null}
      {error ? <Note kind="bad">{error}</Note> : null}
      {busy && !d ? <Skeleton lines={6} /> : null}
    </View>);
  return (
    <View style={{ flex: 1 }}>
      <PullActionsList<ListCard> columns={columns} data={cards} keyExtractor={(l) => l.slug} contentContainerStyle={{ padding: space.l, gap: space.l }} header={header}
        actions={[{ id: 'dates', label: 'Send dates' }, { id: 'post', label: 'Add your listing' }]} onAction={(id) => go(id === 'dates' ? '/contact' : '/post-a-listing')} onRefresh={async () => { await Promise.all([refresh(), site.load()]); }}
        ListEmptyComponent={d && !busy && !error ? (
          <View style={{ gap: space.l }}><Empty title="Nothing fits all of that yet." body="Take a filter off, or send us your dates and we look for you." />
            <Button kind="quiet" title="Send us your dates" onPress={() => go('/contact')} />
            {d.near.length ? <H2>Without your other filters</H2> : null}{d.near.map((l) => <View key={l.slug}>{card(l)}</View>)}</View>) : undefined}
        ListFooterComponent={d && cards.length && d.page < d.pages ? <Button kind="quiet" title={busy ? 'Looking' : `Show more (${(d.total - cards.length).toLocaleString('en-CA')} left)`} onPress={() => { if (!busy) { setBusy(true); setWant(change(want, { page: String(d.page + 1) })); } }} /> : undefined}
        renderItem={({ item, index }) => <Enter i={index}>{card(item)}</Enter>} />
      <GameOffer rules={site.data?.game} />
      <FormModal open={!!sel} onClose={() => setSel(null)} title={sel ? `Request ${sel.title}` : ''} subtitle={sel?.location}>
        {sel ? <RequestForm listing={sel} dateFrom={want.from ?? ''} dateTo={want.to ?? ''} guests={Math.min(Number(want.guests) || 1, sel.max_guests)} replyPromise={site.data?.reply_promise ?? null} contactEmail={site.data?.contact_email ?? 'hello@boook.ca'} onDone={() => setSel(null)} /> : null}
      </FormModal>
    </View>
  );
}
