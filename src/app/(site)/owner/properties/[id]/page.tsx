import Image from 'next/image';
import Link from 'next/link';
import { PhotoEdit } from '@/features/portal/PhotoEdit';
import { notFound } from 'next/navigation';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { Box, btn, btnGold, btnLine, day, field, money, Note, OwnerPage, STATUS } from '@/features/owner/ui';
import { offlineAsk, ownStay, ownStayCancel, photoChange, propertySave, propertySubmit } from '@/server/actions/owner';
import { requireOwner } from '@/server/owners';
import { ownerReferrals } from '@/server/referrals';
import { SERVICES } from '@/lib/cross-sell';
import type { Track } from '@almash/kit/steps';
import { OwnerSteps } from '@/features/steps/OwnerSteps';

type Property = { id: string; title: string; status: string; review: string; review_note: string | null; slug: string; address: string; description: string | null; bedrooms: number | null; beds: number | null; baths: number | null;
  max_guests: number; amenities: string[] | null; house_rules: string | null; price_cents: number; owner_min_cents: number | null; owner_max_cents: number | null; blockers: string[]; min_photos: number;
  photos: Array<{ id: string; cover: boolean; edit: string | null }>; calendar: Array<{ from: string; to: string; what: string; id: string | null; mine: boolean }>; offline: Array<{ from: string; to: string | null; status: string; note: string | null }>;
  agreement: { status: string; token: string; fee_pct: number; signed_at: string | null } | null };
const cents = (c: number | null) => (c === null || c === undefined ? '' : String(c / 100));

export default async function PropertyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { guest, home } = await requireOwner(`/owner/properties/${id}`);
  const sp = await searchParams;
  const p = await rpc<Property>('owner_property', { p_session: guest.session, p: { id } }).catch((e) => { if (e instanceof DbRefusal) notFound(); throw e; });
  const steps = await rpc<Track>('owner_stages', { p_session: guest.session, p_listing: id }).catch(() => null);
  const refs = p.status === 'live' ? await ownerReferrals(guest.session, id).catch(() => null) : null;
  const editable = p.review === 'draft' || p.review === 'changes';
  const today = new Date().toISOString().slice(0, 10);
  return (
    <OwnerPage title={p.title} lead={`${p.address}. ${STATUS[p.status === 'live' ? 'live' : p.review] ?? p.review}.`} current="/owner" unread={home.unread}>
      <Note sp={sp} />
      {p.review === 'changes' && p.review_note && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm"><strong>Our team asked for changes:</strong> {p.review_note}</p>}
      {steps && steps.stage && <Box title="Your steps to go live"><OwnerSteps t={steps} viewer="owner" /></Box>}
      {p.status !== 'live' && (
        <Box title="Before it goes live">
          {p.blockers.length === 0 ? <p>Everything is in. {p.review === 'submitted' ? 'Our team is reviewing it now.' : 'Send it for review.'}</p> : <ul className="list-disc pl-6 text-gray-700">{p.blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
          {editable && <form action={propertySubmit} className="mt-3"><input type="hidden" name="id" value={p.id} /><button className={btnGold}>Send for review</button></form>}
          {p.agreement?.status === 'sent' && <p className="mt-3"><Link className={btnLine} href={`/owner/agreements/${p.agreement.token}`}>Read and sign the agreement</Link></p>}
        </Box>)}
      {p.status === 'live' && <p className="mb-4"><Link className="underline" href={`/book/${p.slug}`}>See the page guests see</Link></p>}

      {p.status === 'live' && (
        <Box title="Guest QR code">
          <p className="text-gray-700">Every guest can scan your property&apos;s code to add a car, a boat or jet ski, tickets or a chauffeur to their stay. It is on your listing page. Print the sign for the property or show it on a screen.</p>
          <p className="mt-3"><Link className={btn} href={`/owner/properties/${p.id}/sign`}>Open the printable sign</Link></p>
          {refs && <p className="mt-3 text-sm text-gray-700">Scans: {refs.scans30} in the last 30 days, {refs.scans} in all. Choices opened: {SERVICES.map((x) => `${x.title.toLowerCase()} ${refs.clicks[x.id] ?? 0}`).join(', ')}.</p>}
        </Box>)}

      <Box title="Details">
        <form action={propertySave} className="grid gap-3">
          <input type="hidden" name="id" value={p.id} />
          {!editable && <p className="text-sm text-gray-700">The property is with our team or live, so the words and rooms change through us: email us what to change. Your price limits change here at any time.</p>}
          <fieldset disabled={!editable} className="grid gap-3">
            <label className="text-sm font-medium">Title<input name="title" defaultValue={p.title} required minLength={3} maxLength={120} className={field} /></label>
            <label className="text-sm font-medium">Description (what guests read, 80 characters or more)<textarea name="description" defaultValue={p.description ?? ''} rows={6} maxLength={4000} className={field} /></label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="text-sm font-medium">Bedrooms<input name="bedrooms" type="number" inputMode="numeric" min={0} max={30} defaultValue={p.bedrooms ?? ''} className={field} /></label>
              <label className="text-sm font-medium">Beds<input name="beds" type="number" inputMode="numeric" min={0} max={60} defaultValue={p.beds ?? ''} className={field} /></label>
              <label className="text-sm font-medium">Bathrooms<input name="baths" type="number" inputMode="decimal" min={0} max={30} step="0.5" defaultValue={p.baths ?? ''} className={field} /></label>
              <label className="text-sm font-medium">Sleeps<input name="max_guests" type="number" inputMode="numeric" min={1} max={50} defaultValue={p.max_guests} className={field} /></label>
            </div>
            <label className="text-sm font-medium">Amenities, separated by commas<input name="amenities" defaultValue={(p.amenities ?? []).join(', ')} className={field} /></label>
            <label className="text-sm font-medium">House rules<textarea name="house_rules" defaultValue={p.house_rules ?? ''} rows={4} maxLength={4000} className={field} /></label>
            <label className="text-sm font-medium">Nightly price you suggest ($)<input name="price" type="number" inputMode="numeric" min={0} step="1" defaultValue={cents(p.price_cents) || ''} className={field} /></label>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium">Lowest nightly price ($)<input name="owner_min" type="number" inputMode="numeric" min={0} step="1" defaultValue={cents(p.owner_min_cents)} className={field} /></label>
            <label className="text-sm font-medium">Highest nightly price ($)<input name="owner_max" type="number" inputMode="numeric" min={0} step="1" defaultValue={cents(p.owner_max_cents)} className={field} /></label>
          </div>
          <p className="text-sm text-gray-600">We set the nightly rate for each date between your lowest and highest price. Leave them empty to let us set it.</p>
          <div><button className={btn}>Save details</button></div>
        </form>
      </Box>

      <Box title="Photos" id="photos">
        <p className="text-sm text-gray-700 mb-3">Real photos of this property only, at least {p.min_photos}. The cover photo is the first guests see: a bright main room or the outside works best. JPG or PNG, up to 12 MB each.</p>
        {p.photos.length > 0 && <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">{p.photos.map((ph, i) => (
          <li key={ph.id} className="border border-gray-200 p-2 has-[details[open]]:col-span-2">
            <Image unoptimized width={320} height={240} src={`/api/photos/${ph.id}${ph.edit ? `?v=${ph.edit}` : ''}`} alt={`${p.title}, photo ${i + 1}${ph.cover ? ', the cover' : ''}`} className="aspect-[4/3] w-full object-cover" />
            <form action={photoChange} className="flex flex-wrap gap-1 mt-2"><input type="hidden" name="listing_id" value={p.id} /><input type="hidden" name="photo_id" value={ph.id} />
              {ph.cover ? <span className="text-xs font-semibold px-2 py-1 bg-[#C9A84C]">Cover</span> : <button name="action" value="cover" className="text-xs underline">Make cover</button>}
              <button name="action" value="up" className="text-xs underline">Earlier</button><button name="action" value="down" className="text-xs underline">Later</button>
              <button name="action" value="remove" className="text-xs underline text-red-700">Remove</button>
              {ph.edit && <button name="action" value="undo" className="text-xs underline">Undo edit</button>}</form>
            <PhotoEdit action="/api/owner/photo-edit" listingId={p.id} photoId={ph.id} />
          </li>))}</ul>}
        <form action="/api/owner/photo" method="post" encType="multipart/form-data" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="listing_id" value={p.id} />
          <label className="text-sm font-medium">Add photos<input name="photos" type="file" accept="image/jpeg,image/png" multiple required className="block mt-1" /></label>
          <button className={btn}>Upload photos</button>
        </form>
      </Box>

      <Box title="Agreement">
        {!p.agreement ? <p className="text-gray-700">Our team sends your management agreement after your call. It shows here to sign.</p>
          : <p>{STATUS[p.agreement.status]}: {p.agreement.fee_pct}% management fee{p.agreement.signed_at ? `, signed ${day(p.agreement.signed_at)}` : ''}. <Link className="underline" href={`/owner/agreements/${p.agreement.token}`}>{p.agreement.status === 'sent' ? 'Read and sign' : 'Read it'}</Link></p>}
      </Box>

      <Box title="Calendar">
        {p.calendar.length === 0 ? <p className="text-gray-600">Nothing booked or blocked ahead.</p> : (
          <ul className="grid gap-2 mb-4">{p.calendar.map((c, i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2"><span>{day(c.from)} to {day(c.to)}: {c.what}</span>
            {c.mine && c.id && c.from > today && <form action={ownStayCancel}><input type="hidden" name="listing_id" value={p.id} /><input type="hidden" name="id" value={c.id} /><button className="text-sm underline">Cancel my stay</button></form>}</li>)}</ul>)}
        {p.status === 'live' && (<>
          <h3 className="font-semibold mb-2">Block your own stay</h3>
          <p className="text-sm text-gray-700 mb-2">Your own nights cost nothing and are not on your statement. Pick nights that are free.</p>
          <form action={ownStay} className="flex flex-wrap items-end gap-3"><input type="hidden" name="listing_id" value={p.id} />
            <label className="text-sm font-medium">First night<input name="check_in" type="date" min={today} required className={field} /></label>
            <label className="text-sm font-medium">Day you leave<input name="check_out" type="date" min={today} required className={field} /></label>
            <label className="text-sm font-medium">Guests<input name="guests" type="number" inputMode="numeric" min={1} max={50} defaultValue={1} className={field} /></label>
            <button className={btn}>Block my stay</button></form>
        </>)}
      </Box>

      {p.status === 'live' && (
        <Box title="Take the property offline">
          <p className="text-sm text-gray-700 mb-2">For repairs, a sale or a break. An Admin answers within one business day. Stays already booked on those dates are moved to a similar place or cancelled with a full refund to the guest, and we tell you each one.</p>
          {p.offline.length > 0 && <ul className="mb-3 text-sm">{p.offline.map((o, i) => <li key={i}>{day(o.from)} to {o.to ? day(o.to) : 'further notice'}: {STATUS[o.status] ?? o.status}{o.note ? `. ${o.note}` : ''}</li>)}</ul>}
          <form action={offlineAsk} className="grid gap-3"><input type="hidden" name="listing_id" value={p.id} />
            <div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium">From<input name="from" type="date" min={today} required className={field} /></label>
              <label className="text-sm font-medium">Until (empty: until you tell us)<input name="to" type="date" min={today} className={field} /></label></div>
            <label className="text-sm font-medium">Why<input name="reason" required minLength={3} maxLength={1000} className={field} /></label>
            <div><button className={btnLine}>Ask to take it offline</button></div></form>
        </Box>)}
      <p className="text-sm text-gray-600">Nightly price now: {p.price_cents > 0 ? money(p.price_cents) : 'not set'}.</p>
    </OwnerPage>
  );
}
