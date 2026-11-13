import { notFound } from 'next/navigation';
import { btn, Card, Flash, Head, input } from '@/features/portal/ui';
import { listingSave } from '@/server/actions/staff';
import { door, requireAdmin } from '@/server/session';

type L = Record<string, unknown> & { id: string; title: string };
type Data = { listing: L | null; cities: Array<{ id: string; name: string }>; areas: Array<{ id: string; name: string }>; types: Array<{ id: string; label: string }> };
const v = (l: L | null, k: string) => (l && l[k] !== null && l[k] !== undefined ? String(l[k]) : '');
const F = ({ label, name, l, type = 'text', hint, required }: { label: string; name: string; l: L | null; type?: string; hint?: string; required?: boolean }) => (
  <label className="text-sm block">{label}{hint && <span className="text-xs text-gray-500"> ({hint})</span>}<input name={name} type={type} defaultValue={v(l, name)} required={required} className={input} /></label>);

// Admin only: one listing. The exact address is stored here and shown nowhere on the public site.
export default async function ListingEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  const isNew = id === 'new';
  if (!isNew && !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireAdmin(`/admin/listings/${id}`);
  const d = await door<Data>(staff, 'admin_read', 'listing', { id: isNew ? '00000000-0000-0000-0000-000000000000' : id });
  if (!isNew && !d.listing) notFound();
  const l = d.listing;
  const sel = (name: string, label: string, opts: Array<[string, string]>, blank?: string) => (
    <label className="text-sm block">{label}<select name={name} defaultValue={v(l, name)} className={input}>{blank !== undefined && <option value="">{blank}</option>}{opts.map(([val, text]) => <option key={val} value={val}>{text}</option>)}</select></label>);
  const check = (name: string, label: string, dflt = false) => <label className="text-sm flex items-center gap-2"><input type="checkbox" name={name} defaultChecked={l ? l[name] === true : dflt} />{label}</label>;
  return (<>
    <Head title={isNew ? 'Add a listing' : l!.title} lead="Only the fields on this form are saved." />
    <Flash sp={await searchParams} />
    <form action={listingSave}>
      <input type="hidden" name="id" value={isNew ? '' : id} /><input type="hidden" name="back" value={`/admin/listings/${id}`} />
      <Card title="What it is"><div className="grid md:grid-cols-2 gap-3">
        <F label="Title" name="title" l={l} required />
        {sel('category', 'Category', [['property', 'Property'], ['vehicle', 'Vehicle'], ['boat', 'Boat'], ['club', 'Club & Lounge'], ['event', 'Event']])}
        {sel('property_type', 'Property type', d.types.map((t) => [t.id, t.label]), 'Not a property')}
        {sel('status', 'State', [['draft', 'Draft'], ['live', 'Live'], ['hidden', 'Hidden']])}
        <label className="text-sm block md:col-span-2">Description<textarea name="description" rows={3} defaultValue={v(l, 'description')} className={input} /></label>
        <label className="text-sm block md:col-span-2">Search copy <span className="text-xs text-gray-500">(a second paragraph for the listing page: what is nearby, who it suits)</span><textarea name="search_copy" rows={2} defaultValue={v(l, 'search_copy')} className={input} /></label>
        <label className="text-sm block md:col-span-2">Photo addresses <span className="text-xs text-gray-500">(one https address per line; real photos only for a real listing)</span><textarea name="images" rows={3} defaultValue={Array.isArray(l?.images) ? (l!.images as string[]).join('\n') : ''} className={input} /></label>
        <div className="flex flex-wrap gap-4 md:col-span-2">{check('available', 'Available', true)}{check('featured', 'Featured')}{check('is_sample', 'Sample item (not a real listing)')}</div>
      </div></Card>
      <Card title="Where"><div className="grid md:grid-cols-2 gap-3">
        <F label="Public location" name="location_label" l={l} hint="street or neighbourhood name only" />
        {sel('market', 'Marketplace filter', [['Toronto', 'Toronto'], ['GTA', 'GTA'], ['USA', 'USA']])}
        {sel('city_id', 'City', d.cities.map((c) => [c.id, c.name]), 'No city')}
        {sel('area_id', 'Neighbourhood', d.areas.map((a) => [a.id, a.name]), 'No neighbourhood')}
        <label className="text-sm block md:col-span-2">Exact address <span className="text-xs text-gray-500">(private: never on the site; a guest sees it only with a paid, signed stay)</span><input name="exact_address" defaultValue={v(l, 'exact_address')} autoComplete="off" className={input} /></label>
      </div></Card>
      <Card title="Price and space"><div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className="text-sm block">Price (dollars)<input name="price" type="number" min="0" step="0.01" required defaultValue={l ? String(Number(l.price_cents) / 100) : ''} className={input} /></label>
        {sel('price_unit', 'Per', [['night', 'night'], ['day', 'day'], ['evening', 'evening'], ['person', 'person'], ['half-day', 'half day'], ['hour', 'hour']])}
        <label className="text-sm block">Monthly price (dollars)<input name="monthly_price" type="number" min="0" step="0.01" defaultValue={l?.monthly_price_cents ? String(Number(l.monthly_price_cents) / 100) : ''} className={input} /></label>
        <F label="Max guests" name="max_guests" l={l} type="number" /><F label="Bedrooms" name="bedrooms" l={l} type="number" /><F label="Beds" name="beds" l={l} type="number" /><F label="Bathrooms" name="baths" l={l} type="number" />
        <F label="Check-in from" name="check_in_time" l={l} hint="HH:MM, empty uses Settings" /><F label="Check-out by" name="check_out_time" l={l} hint="HH:MM" />
        <label className="text-sm block col-span-2 md:col-span-4">Amenities <span className="text-xs text-gray-500">(comma separated)</span><input name="amenities" defaultValue={Array.isArray(l?.amenities) ? (l!.amenities as string[]).join(', ') : ''} className={input} /></label>
        <label className="text-sm block col-span-2 md:col-span-4">House rules<textarea name="house_rules" rows={2} defaultValue={v(l, 'house_rules')} className={input} /></label>
      </div></Card>
      <button className={btn}>Save listing</button>
    </form>
  </>);
}
