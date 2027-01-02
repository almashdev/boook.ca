import { useState } from 'react';
import { Text, View } from 'react-native';
import type { ListingPage } from '../../api-admin';
import type { AdminProps } from './kit';
import { Button, Choice, Flag, H1, Line, M, N, Note, P, Say, Section, Skeleton, T, useAct, useForm, useLoad, Screen, sure } from './kit';
import { AddressHits } from '../AddressHits';
import { CATEGORY } from '../Flows/logic';
import { feedUrlOk, listingBody, listingForm, when } from './logic';
import { space } from '../../theme';

const CATS: Array<[string, string]> = [['property', 'Property'], ['vehicle', 'Vehicle'], ['boat', 'Boat']];

const STATES: Array<[string, string]> = [['draft', 'Draft'], ['live', 'Live'], ['hidden', 'Hidden']];

const MARKETS: Array<[string, string]> = [['Toronto', 'Toronto'], ['GTA', 'GTA']];
/** An old listing of a kind or market we stopped offering keeps it when it is saved. */
const kept = (all: Array<[string, string]>, v: string): Array<[string, string]> => (!v || all.some(([k]) => k === v) ? all : [...all, [v, `${CATEGORY[v] ?? v} (no longer offered)`]]);

const UNITS: Array<[string, string]> = [['night', 'night'], ['day', 'day'], ['evening', 'evening'], ['person', 'person'], ['half-day', 'half day'], ['hour', 'hour']];

export function ListingEdit({ api, go, id }: AdminProps & { id: string }) {
  const { data, err, reload, loading } = useLoad(() => api.listing(id));
  if (loading) return <Screen><H1>Listing</H1><Skeleton lines={6} /></Screen>;
  if (!data) return <Screen><H1>Listing</H1><Note kind="bad">{err?.error ?? 'No connection. Check your signal and try again.'}</Note><Button kind="quiet" title="Try again" onPress={reload} /></Screen>;
  return <ListingForm key={data.listing?.id ?? 'new'} api={api} go={go} id={id} d={data} reload={reload} />;
}

function ListingForm({ api, go, id, d, reload }: AdminProps & { id: string; d: ListingPage; reload: () => Promise<void> }) {
  const isNew = id === 'new';
  const l = d.listing;
  const { v, set } = useForm(listingForm(l));
  const save = useAct();
  const s = (k: string) => (v[k] as string) ?? '';
  const b = (k: string) => v[k] === true;
  const submit = async () => {
    const ok = await save.run(async () => { const r = await api.saveListing(listingBody(id, v)); if (r.ok && isNew) go('listing', r.data.id); return r; }, 'Saved.');
    if (ok && !isNew) reload();
  };
  return (
    <Screen>
      <H1>{isNew ? 'Add a listing' : l!.title}</H1>
      <P quiet>Only the fields on this form are saved.</P>
      <Section title="What it is">
        <T label="Title" value={s('title')} onChangeText={set('title')} autoCapitalize="sentences" />
        <Choice label="Category" value={s('category')} options={kept(CATS, s('category'))} onChange={set('category')} />
        <Choice label="Property type" value={s('property_type')} options={[['', 'Not a property'], ...d.types.map((t): [string, string] => [t.id, t.label])]} onChange={set('property_type')} />
        <Choice label="State" value={s('status')} options={STATES} onChange={set('status')} />
        <M label="Description" value={s('description')} onChangeText={set('description')} />
        <M label="Search copy (a second paragraph for the listing page: what is nearby, who it suits)" value={s('search_copy')} onChangeText={set('search_copy')} rows={2} />
        <M label="Photo addresses (one https address per line; real photos only for a real listing)" value={s('images')} onChangeText={set('images')} />
        <Flag label="Available" value={b('available')} onChange={set('available')} /><Flag label="Featured" value={b('featured')} onChange={set('featured')} /><Flag label="Sample item (not a real listing)" value={b('is_sample')} onChange={set('is_sample')} />
      </Section>
      <Section title="Where">
        <T label="Public location (street or neighbourhood name only)" value={s('location_label')} onChangeText={set('location_label')} autoCapitalize="words" />
        <Choice label="Marketplace filter" value={s('market')} options={kept(MARKETS, s('market'))} onChange={set('market')} />
        <Choice label="City" value={s('city_id')} options={[['', 'No city'], ...d.cities.map((x): [string, string] => [x.id, x.name])]} onChange={set('city_id')} />
        <Choice label="Neighbourhood" value={s('area_id')} options={[['', 'No neighbourhood'], ...d.areas.map((x): [string, string] => [x.id, x.name])]} onChange={set('area_id')} />
        <T label="Exact address (private: never on the site; a guest sees it only with a paid, signed stay)" value={s('exact_address')} onChangeText={set('exact_address')} autoComplete="off" />
        <AddressHits value={s('exact_address')} ask={api.addresses} onPick={(h) => { set('exact_address')(h.label); if (h.city_id && d.cities.some((x) => x.id === h.city_id)) set('city_id')(h.city_id); }} />
      </Section>
      <Section title="Price and space">
        <N label="Price (dollars)" value={s('price')} onChangeText={set('price')} />
        <Choice label="Per" value={s('price_unit')} options={UNITS} onChange={set('price_unit')} />
        <N label="Monthly price (dollars)" value={s('monthly_price')} onChangeText={set('monthly_price')} />
        <N label="Max guests" value={s('max_guests')} onChangeText={set('max_guests')} /><N label="Bedrooms" value={s('bedrooms')} onChangeText={set('bedrooms')} />
        <N label="Beds" value={s('beds')} onChangeText={set('beds')} /><N label="Bathrooms" value={s('baths')} onChangeText={set('baths')} />
        <T label="Check-in from (HH:MM, empty uses Settings)" value={s('check_in_time')} onChangeText={set('check_in_time')} /><T label="Check-out by (HH:MM)" value={s('check_out_time')} onChangeText={set('check_out_time')} />
        <T label="Amenities (comma separated)" value={s('amenities')} onChangeText={set('amenities')} autoCapitalize="sentences" />
        <M label="House rules" value={s('house_rules')} onChangeText={set('house_rules')} rows={2} />
      </Section>
      <Section title="Stays: rates, deposit and access">
        <N label="Weekend night (dollars)" value={s('weekend_price')} onChangeText={set('weekend_price')} /><N label="Cleaning fee (dollars)" value={s('cleaning_fee')} onChangeText={set('cleaning_fee')} />
        <N label="Weekly discount % (7 nights or more)" value={s('weekly_discount_pct')} onChangeText={set('weekly_discount_pct')} /><N label="Monthly discount % (28 nights or more)" value={s('monthly_discount_pct')} onChangeText={set('monthly_discount_pct')} />
        <N label="Minimum nights" value={s('min_nights')} onChangeText={set('min_nights')} />
        <N label="Damage deposit hold (dollars, empty uses the Settings default)" value={s('deposit')} onChangeText={set('deposit')} />
        <Flag label="Instant book: available dates get their offer at once" value={b('instant_book')} onChange={set('instant_book')} />
        <T label="Access code (private, like the address)" value={s('access_code')} onChangeText={set('access_code')} autoComplete="off" />
        <T label="How to get in (private)" value={s('access_notes')} onChangeText={set('access_notes')} autoComplete="off" />
      </Section>
      <Button title="Save listing" onPress={submit} busy={save.busy} /><Say m={save.msg} />
      {!isNew && d.owners ? <OwnerCard api={api} id={id} owners={d.owners.owners} current={(l as Record<string, unknown>).owner_id as string | null ?? null} /> : null}
      {!isNew && d.feeds ? <Feeds api={api} id={id} token={d.feeds.ical_token} feeds={d.feeds.feeds} reload={reload} /> : null}
    </Screen>
  );
}

function OwnerCard({ api, id, owners, current }: { api: AdminProps['api']; id: string; owners: Array<{ id: string; name: string }>; current: string | null }) {
  const [o, setO] = useState(current ?? ''); const a = useAct();
  return (
    <Section title="Owner and photos">
      <Choice label="Owner" value={o} options={[['', "BOOOK's own place"], ...owners.map((w): [string, string] => [w.id, w.name])]} onChange={setO} />
      <Button kind="quiet" title="Save the owner" busy={a.busy} onPress={() => a.run(() => api.setOwner(id, o), 'Saved.')} /><Say m={a.msg} />
      <P quiet>Photos, review and the owner&apos;s price limits are on the owner&apos;s listing page in the staff portal.</P>
    </Section>
  );
}

function Feeds({ api, id, token, feeds, reload }: { api: AdminProps['api']; id: string; token: string; feeds: Array<{ id: string; name: string; url: string; last_ok_at: string | null; last_error: string | null; fails_in_row: number; events: number }>; reload: () => Promise<void> }) {
  const { v, set, reset } = useForm({ name: '', url: '' }); const a = useAct(reload);
  return (
    <Section title="Calendars with listing sites">
      <P>Give this address to Airbnb, VRBO or any site that imports a calendar. It shows this listing&apos;s confirmed stays and blocks as busy days, with no names.</P>
      <Text selectable accessibilityLabel="Calendar address to give a listing site" style={{ fontFamily: 'Courier', fontSize: 13 }}>{`https://boook.ca/api/ical/${token}.ics`}</Text>
      {feeds.map((f) => (
        <View key={f.id} style={{ gap: space.xs }}>
          <Line k={f.name} v={f.url} badge={f.fails_in_row > 0 ? `Failing: ${f.last_error ?? 'no answer'}` : f.last_ok_at ? `Read ${when(f.last_ok_at)}, ${f.events} bookings` : 'Not read yet'} tone={f.fails_in_row > 0 ? 'warn' : f.last_ok_at ? 'ok' : 'accent'} />
          <Button kind="quiet" title={`Disconnect ${f.name}`} onPress={async () => { if (await sure('Disconnect this calendar?', `${f.name} stops showing on this listing.`, 'Disconnect')) a.run(() => api.removeFeed(f.id), 'Disconnected.'); }} />
        </View>))}
      <T label="Site" placeholder="Airbnb" value={v.name} onChangeText={set('name')} autoCapitalize="words" />
      <T label="Its calendar address (https, ends in .ics)" value={v.url} onChangeText={set('url')} keyboardType="url" />
      <Button kind="quiet" title="Connect" busy={a.busy} disabled={!v.name.trim() || !feedUrlOk(v.url)} onPress={async () => { if (await a.run(() => api.addFeed(id, v.name.trim(), v.url.trim()), 'Connected.')) reset(); }} /><Say m={a.msg} />
    </Section>
  );
}
