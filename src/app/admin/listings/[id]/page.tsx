import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, when } from '@/features/portal/ui';
import { feedAdd, feedRemove, listingOwner, listingSave } from '@/server/actions/staff';
import { CATEGORY_LABELS } from '@/lib/cards';
import { AddressField } from '@/features/addresses/AddressField';
import { dayRange } from '@/lib/dates';
import { origin } from '@/server/env';
import { door, requireAdmin } from '@/server/session';

type L = Record<string, unknown> & { id: string; title: string };
type Data = { listing: L | null; cities: Array<{ id: string; name: string }>; areas: Array<{ id: string; name: string }>; types: Array<{ id: string; label: string }>; waits: Array<{ check_in: string; check_out: string; people: number }> };
const v = (l: L | null, k: string) => (l && l[k] !== null && l[k] !== undefined ? String(l[k]) : '');
const F = ({ label, name, l, type = 'text', hint, required }: { label: string; name: string; l: L | null; type?: string; hint?: string; required?: boolean }) => (
  <label className="text-sm block">{label}{hint && <span className="text-xs text-gray-500"> ({hint})</span>}<input name={name} type={type} inputMode={type === 'number' ? 'decimal' : undefined} defaultValue={type === 'time' ? v(l, name).slice(0, 5) : v(l, name)} required={required} className={input} /></label>);

// Admin only: one listing. The exact address is stored here and shown nowhere on the public site.
export default async function ListingEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  const isNew = id === 'new';
  if (!isNew && !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireAdmin(`/admin/listings/${id}`);
  const d = await door<Data>(staff, 'admin_read', 'listing', { id: isNew ? '00000000-0000-0000-0000-000000000000' : id });
  if (!isNew && !d.listing) notFound();
  const l = d.listing;
  const feeds = isNew ? null : await door<{ ical_token: string; feeds: Array<{ id: string; name: string; url: string; last_ok_at: string | null; last_error: string | null; fails_in_row: number; events: number }> } | null>(staff, 'staff_read', 'feeds', { id });
  const waits = isNew ? [] : d.waits;
  const sel = (name: string, label: string, opts: Array<[string, string]>, blank?: string) => (
    <label className="text-sm block">{label}<select name={name} defaultValue={v(l, name)} className={input}>{blank !== undefined && <option value="">{blank}</option>}{opts.map(([val, text]) => <option key={val} value={val}>{text}</option>)}</select></label>);
  // an old listing of a kind or market we stopped offering keeps it when the form is saved
  const kept = (name: string, opts: Array<[string, string]>): Array<[string, string]> => { const x = v(l, name); return !x || opts.some(([o]) => o === x) ? opts : [...opts, [x, `${CATEGORY_LABELS[x] ?? x} (no longer offered)`]]; };
  const check = (name: string, label: string, dflt = false) => <label className="text-sm flex items-center gap-2"><input type="checkbox" role="switch" className="switch" name={name} defaultChecked={l ? l[name] === true : dflt} />{label}</label>;
  return (<>
    <Head title={isNew ? 'Add a listing' : l!.title} lead="Only the fields on this form are saved." />
    <Flash sp={await searchParams} />
    <form action={listingSave}>
      <input type="hidden" name="id" value={isNew ? '' : id} /><input type="hidden" name="back" value={`/admin/listings/${id}`} />
      <Card title="What it is"><div className="grid md:grid-cols-2 gap-3">
        <F label="Title" name="title" l={l} required />
        {sel('category', 'Category', kept('category', [['property', 'Property'], ['vehicle', 'Vehicle'], ['boat', 'Boat']]))}
        {sel('property_type', 'Property type', d.types.map((t) => [t.id, t.label]), 'Not a property')}
        {sel('status', 'State', [['draft', 'Draft'], ['live', 'Live'], ['hidden', 'Hidden']])}
        <label className="text-sm block md:col-span-2">Description<textarea name="description" rows={3} defaultValue={v(l, 'description')} className={input} /></label>
        <label className="text-sm block md:col-span-2">Search copy <span className="text-xs text-gray-500">(a second paragraph for the listing page: what is nearby, who it suits)</span><textarea name="search_copy" rows={2} defaultValue={v(l, 'search_copy')} className={input} /></label>
        <label className="text-sm block md:col-span-2">Photo addresses <span className="text-xs text-gray-500">(one https address per line; real photos only for a real listing)</span><textarea name="images" rows={3} defaultValue={Array.isArray(l?.images) ? (l!.images as string[]).join('\n') : ''} className={input} /></label>
        <div className="flex flex-wrap gap-4 md:col-span-2">{check('available', 'Available', true)}{check('featured', 'Featured')}{check('is_sample', 'Sample item (not a real listing)')}</div>
      </div></Card>
      <Card title="Where"><div className="grid md:grid-cols-2 gap-3">
        <F label="Public location" name="location_label" l={l} hint="street or neighbourhood name only" />
        {sel('market', 'Marketplace filter', kept('market', [['Toronto', 'Toronto'], ['GTA', 'GTA']]))}
        {sel('city_id', 'City', d.cities.map((c) => [c.id, c.name]), 'No city')}
        {sel('area_id', 'Neighbourhood', d.areas.map((a) => [a.id, a.name]), 'No neighbourhood')}
        <label className="text-sm block md:col-span-2">Exact address <span className="text-xs text-gray-500">(private: never on the site; a guest sees it only with a paid, signed stay)</span><AddressField name="exact_address" label="Exact address (private)" value={v(l, 'exact_address')} autoComplete="off" className={input} /></label>
      </div></Card>
      <Card title="Price and space"><div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
        <label className="text-sm block">Price (dollars)<input name="price" type="number" inputMode="decimal" min="0" step="0.01" required defaultValue={l ? String(Number(l.price_cents) / 100) : ''} className={input} /></label>
        {sel('price_unit', 'Per', [['night', 'night'], ['day', 'day'], ['evening', 'evening'], ['person', 'person'], ['half-day', 'half day'], ['hour', 'hour']])}
        <label className="text-sm block">Monthly price (dollars)<input name="monthly_price" type="number" inputMode="decimal" min="0" step="0.01" defaultValue={l?.monthly_price_cents ? String(Number(l.monthly_price_cents) / 100) : ''} className={input} /></label>
        <F label="Max guests" name="max_guests" l={l} type="number" /><F label="Bedrooms" name="bedrooms" l={l} type="number" /><F label="Beds" name="beds" l={l} type="number" /><F label="Bathrooms" name="baths" l={l} type="number" />
        <F label="Check-in from" name="check_in_time" l={l} type="time" hint="empty uses Settings" /><F label="Check-out by" name="check_out_time" l={l} type="time" />
        <label className="text-sm block col-span-2 md:col-span-4">Amenities <span className="text-xs text-gray-500">(comma separated)</span><input name="amenities" defaultValue={Array.isArray(l?.amenities) ? (l!.amenities as string[]).join(', ') : ''} className={input} /></label>
        <label className="text-sm block col-span-2 md:col-span-4">House rules<textarea name="house_rules" rows={2} defaultValue={v(l, 'house_rules')} className={input} /></label>
      </div></Card>
      <Card title="Stays: rates, deposit and access"><div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
        <label className="text-sm block">Weekend night (dollars)<input name="weekend_price" type="number" inputMode="decimal" min="0" step="0.01" defaultValue={l?.weekend_price_cents != null ? String(Number(l.weekend_price_cents) / 100) : ''} className={input} /></label>
        <label className="text-sm block">Cleaning fee (dollars)<input name="cleaning_fee" type="number" inputMode="decimal" min="0" step="0.01" defaultValue={l?.cleaning_fee_cents ? String(Number(l.cleaning_fee_cents) / 100) : ''} className={input} /></label>
        <F label="Weekly discount %" name="weekly_discount_pct" l={l} type="number" hint="7 nights or more" /><F label="Monthly discount %" name="monthly_discount_pct" l={l} type="number" hint="28 nights or more" />
        <F label="Minimum nights" name="min_nights" l={l} type="number" />
        <label className="text-sm block">Damage deposit hold (dollars)<input name="deposit" type="number" inputMode="decimal" min="0" step="0.01" defaultValue={l?.deposit_cents != null ? String(Number(l.deposit_cents) / 100) : ''} placeholder="Settings default" className={input} /></label>
        <div className="flex items-end col-span-2">{check('instant_book', 'Instant book: available dates get their offer at once')}</div>
        <label className="text-sm block col-span-2">Access code <span className="text-xs text-gray-500">(private, like the address)</span><input name="access_code" defaultValue={v(l, 'access_code')} autoComplete="off" className={input} /></label>
        <label className="text-sm block col-span-2">How to get in <span className="text-xs text-gray-500">(private)</span><input name="access_notes" defaultValue={v(l, 'access_notes')} autoComplete="off" className={input} /></label>
      </div></Card>
      <div className="mb-6"><button className={btn}>Save listing</button></div>
    </form>
    {!isNew && <OwnerCard id={id} staff={staff} current={(l as Record<string, unknown> | null)?.owner_id as string | null ?? null} />}
    {waits.length > 0 && <div id="waits"><Card title="Waiting for dates"><p className="text-sm mb-2">These guests asked to be told when the nights open. Open the nights and each one gets an email by itself.</p>
      <ul className="text-sm list-disc pl-5">{waits.map((w) => <li key={w.check_in + w.check_out}>{dayRange(w.check_in, w.check_out)}: {w.people} {w.people === 1 ? 'person' : 'people'}</li>)}</ul></Card></div>}
    {!isNew && feeds && <Card title="Calendars with listing sites">
      <p className="text-sm mb-2">Give this address to Airbnb, VRBO or any site that imports a calendar. It shows this listing&apos;s confirmed stays and blocks as busy days, with no names.</p>
      <p className="text-xs font-mono break-all bg-[var(--grey-50)] border border-[var(--line)] p-2 mb-4" data-testid="ical-out">{`${origin()}/api/ical/${feeds.ical_token}.ics`}</p>
      {feeds.feeds.length > 0 && <ul className="divide-y divide-[var(--line)] text-sm mb-3">{feeds.feeds.map((f) => <li key={f.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
        <span><strong>{f.name}</strong> <span className="text-xs break-all text-[var(--text-2)]">{f.url}</span><br />{f.fails_in_row > 0 ? <Badge tone="warn">Failing: {f.last_error ?? 'no answer'}</Badge> : f.last_ok_at ? <Badge tone="dark">Read {when(f.last_ok_at)}, {f.events} bookings</Badge> : <Badge>Not read yet</Badge>}</span>
        <form action={feedRemove}><input type="hidden" name="back" value={`/admin/listings/${id}`} /><input type="hidden" name="id" value={f.id} /><button className={btn2}>Disconnect</button></form></li>)}</ul>}
      <form action={feedAdd} className="grid md:grid-cols-4 gap-2 items-end"><input type="hidden" name="back" value={`/admin/listings/${id}`} /><input type="hidden" name="listing_id" value={id} />
        <label className="text-sm block">Site<input name="name" placeholder="Airbnb" required className={input} /></label>
        <label className="text-sm block md:col-span-2">Its calendar address (https, ends in .ics)<input name="url" type="url" required className={input} /></label>
        <button className={btn2}>Connect</button></form>
    </Card>}
  </>);
}

// Who owns the place (empty: BOOOK's own), and its photos and review on the owners page.
async function OwnerCard({ id, staff, current }: { id: string; staff: Awaited<ReturnType<typeof requireAdmin>>; current: string | null }) {
  const o = await door<{ owners: Array<{ id: string; name: string }> }>(staff, 'staff_read', 'owners');
  return (<Card title="Owner and photos">
    <form action={listingOwner} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="listing_id" value={id} /><input type="hidden" name="back" value={`/admin/listings/${id}`} />
      <label className="text-sm">Owner<select name="owner_id" defaultValue={current ?? ''} className={input}><option value="">BOOOK&apos;s own place</option>{o.owners.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      <button className={btn2}>Save the owner</button></form>
    <p className="text-sm mt-3"><Link className="underline" href={`/staff/owners/listing/${id}`}>Photos, review and the owner&apos;s price limits</Link></p>
  </Card>);
}
