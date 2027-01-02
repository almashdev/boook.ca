import { DateField } from '@almash/kit/ui/date-field';
import { Photos } from '@/features/uploads/parts';
import { torontoToday } from '@/lib/toronto-day';
import Image from 'next/image';
import Link from 'next/link';
import { PhotoEdit } from '@/features/portal/PhotoEdit';
import { notFound } from 'next/navigation';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { Box, btn, btnGold, btnLine, day, field, money, Note, OwnerPage, STATUS } from '@/features/owner/ui';
import { COVER_AUTO, COVER_BEST } from '@/lib/photo-edit';
import { offlineAsk, ownStay, photoChange, propertySave, propertySubmit } from '@/server/actions/owner';
import { MonthCalendar, type CalendarView } from '@/features/owner/MonthCalendar';
import { requireOwner } from '@/server/owners';
import { dayRange } from '@/lib/dates';
import { ownerReferrals } from '@/server/referrals';
import { SERVICES } from '@/lib/cross-sell';
import type { Track } from '@almash/kit/steps';
import { OwnerSteps } from '@/features/steps/OwnerSteps';

type Property = { id: string; title: string; status: string; review: string; review_note: string | null; slug: string; address: string; description: string | null; bedrooms: number | null; beds: number | null; baths: number | null;
  max_guests: number; amenities: string[] | null; house_rules: string | null; price_cents: number; owner_min_cents: number | null; owner_max_cents: number | null; blockers: string[]; min_photos: number;
  photos: Array<{ id: string; cover: boolean; edit: string | null }>; calendar: Array<{ from: string; to: string; what: string; id: string | null; mine: boolean }>; offline: Array<{ from: string; to: string | null; status: string; note: string | null }>;
  cover_auto: boolean; agreement: { status: string; token: string; fee_pct: number; fee_words: string; signed_at: string | null } | null };
const cents = (c: number | null) => (!c ? '' : String(c / 100));

export default async function PropertyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string; month?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { guest, home } = await requireOwner(`/owner/properties/${id}`);
  const sp = await searchParams;
  const p = await rpc<Property>('owner_property', { p_session: guest.session, p: { id } }).catch((e) => { if (e instanceof DbRefusal) notFound(); throw e; });
  const steps = await rpc<Track>('owner_stages', { p_session: guest.session, p_listing: id }).catch(() => null);
  const refs = p.status === 'live' ? await ownerReferrals(guest.session, id).catch(() => null) : null;
  const editable = p.review === 'draft' || p.review === 'changes';
  const cal = await rpc<CalendarView>('owner_calendar', { p_session: guest.session, p: { listing_id: id, month: /^20\d\d-(0[1-9]|1[0-2])$/.test(sp.month ?? '') ? sp.month : '' } }).catch(() => null);
  const today = cal?.today ?? torontoToday();
  // a draft has an empty calendar, so what is left to fill in comes first
  const calendar = (
    <Box title="Calendar" id="calendar">
      {cal && <MonthCalendar c={cal} base={`/owner/properties/${p.id}`} />}
      {p.status === 'live' && cal?.limits.on && (<div className="border-t border-gray-200 mt-5 pt-4">
        <h3 className="font-semibold mb-1">Block nights for yourself</h3>
        <p className="text-sm text-gray-700 mb-2">Your own nights cost nothing and are not on your statement. Pick nights that are available, up to {cal.limits.max_nights} at a time{cal.limits.max_per_year ? ` and ${cal.limits.max_per_year} in a year` : ''}. Our team sees them on the calendar.</p>
        <form action={ownStay} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"><input type="hidden" name="listing_id" value={p.id} /><input type="hidden" name="month" value={cal.month} />
          <label className="text-sm font-medium">First night<DateField name="check_in" min={today} required className={field} /></label>
          <label className="text-sm font-medium">Day you leave<DateField name="check_out" min={today} required className={field} /></label>
          <label className="text-sm font-medium">Guests<input name="guests" type="number" inputMode="numeric" min={1} max={50} defaultValue={1} className={field} /></label>
          <label className="text-sm font-medium">Reason (optional)<input name="reason" maxLength={200} placeholder="Family visit" className={field} /></label>
          <div className="sm:col-span-2 lg:col-span-4"><button className={btn}>Block these nights</button></div></form>
      </div>)}
    </Box>
  );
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

      {p.status === 'live' && calendar}

      {p.status === 'live' && (
        <Box title="Guest QR code">
          <p className="text-gray-700">Every guest can scan your property&apos;s code to add a car, a boat or jet ski, or a chauffeur to their stay. It is on your listing page. Print the sign for the property or show it on a screen.</p>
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
          <div className="grid grid-cols-2 gap-3 items-end">
            <label className="text-sm font-medium">Lowest nightly price ($)<input name="owner_min" type="number" inputMode="numeric" min={0} step="1" defaultValue={cents(p.owner_min_cents)} className={field} /></label>
            <label className="text-sm font-medium">Highest nightly price ($)<input name="owner_max" type="number" inputMode="numeric" min={0} step="1" defaultValue={cents(p.owner_max_cents)} className={field} /></label>
          </div>
          <p className="text-sm text-gray-600">We set the nightly rate for each date between your lowest and highest price. Leave them empty to let us set it.</p>
          <div><button className={btn}>Save details</button></div>
        </form>
      </Box>

      <Box title="Photos" id="photos">
        <p className="text-sm text-gray-700 mb-3">Real photos of this property only, at least {p.min_photos}. The cover photo is the first guests see: a bright main room or the outside works best. Pick as many as you like at once: they are sent while you carry on.</p>
        {p.photos.length > 1 && (p.cover_auto ? <p className="text-sm text-gray-700 mb-3" data-testid="cover-auto">{COVER_AUTO}</p>
          : <form action={photoChange} className="mb-3"><input type="hidden" name="listing_id" value={p.id} /><input type="hidden" name="photo_id" value={p.photos[0]!.id} /><button name="action" value="best" className="text-sm underline min-h-11">{COVER_BEST}</button></form>)}
        {p.photos.length > 0 && <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">{p.photos.map((ph, i) => (
          <li key={ph.id} className="border border-gray-200 p-2 has-[details[open]]:col-span-2">
            <Image unoptimized width={320} height={240} src={`/api/photos/${ph.id}${ph.edit ? `?v=${ph.edit}` : ''}`} alt={`${p.title}, photo ${i + 1}${ph.cover ? ', the cover' : ''}`} className="aspect-[4/3] w-full object-cover" />
            <form action={photoChange} className="flex flex-wrap items-center gap-x-2 mt-2"><input type="hidden" name="listing_id" value={p.id} /><input type="hidden" name="photo_id" value={ph.id} />
              {ph.cover ? <span className="text-xs font-semibold px-2 py-1 bg-[#C9A84C]">Cover</span> : <button name="action" value="cover" className="text-sm underline min-h-11 px-1">Make cover</button>}
              {i > 0 && <button name="action" value="up" className="text-sm underline min-h-11 px-1">Earlier</button>}{i < p.photos.length - 1 && <button name="action" value="down" className="text-sm underline min-h-11 px-1">Later</button>}
              <button name="action" value="remove" className="text-sm underline text-red-700 min-h-11 px-1">Remove</button>
              {ph.edit && <button name="action" value="undo" className="text-sm underline min-h-11 px-1">Undo edit</button>}</form>
            <PhotoEdit action="/api/owner/photo-edit" listingId={p.id} photoId={ph.id} />
          </li>))}</ul>}
        <Photos queue="account" group={`place:${p.id}`} sender="place" args={{ listing_id: p.id }} label="Add photos" max={60} already={p.photos.length} />
      </Box>

      {p.status !== 'live' && calendar}

      <Box title="House guide">
        <p className="text-gray-700">Wifi, parking, heating, garbage day, appliances and shut-offs, in one place for your guests. Only a guest with a signed, paid stay sees it, from shortly before check-in.</p>
        <p className="mt-3"><Link className={btnLine} href={`/owner/properties/${p.id}/guide`}>Write the house guide</Link></p>
      </Box>

      <Box title="Agreement">
        {!p.agreement ? <p className="text-gray-700">Our team sends your management agreement after your call. It shows here to sign.</p>
          : <p>{STATUS[p.agreement.status]}: {p.agreement.fee_words}{p.agreement.signed_at ? `, signed ${day(p.agreement.signed_at)}` : ''}. <Link className="underline" href={`/owner/agreements/${p.agreement.token}`}>{p.agreement.status === 'sent' ? 'Read and sign' : 'Read it'}</Link></p>}
      </Box>

      {p.status === 'live' && (
        <Box title="Take the property offline">
          <p className="text-sm text-gray-700 mb-2">For repairs, a sale or a break. An Admin answers within one business day. Stays already booked on those dates are moved to a similar place or cancelled with a full refund to the guest, and we tell you each one.</p>
          {p.offline.length > 0 && <ul className="mb-3 text-sm">{p.offline.map((o, i) => <li key={i}>{o.to ? dayRange(o.from, o.to) : `${day(o.from)} until further notice`}: {STATUS[o.status] ?? o.status}{o.note ? `. ${o.note}` : ''}</li>)}</ul>}
          <form action={offlineAsk} className="grid gap-3"><input type="hidden" name="listing_id" value={p.id} />
            <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3 items-end"><label className="text-sm font-medium">From<DateField name="from" min={today} required className={field} /></label>
              <label className="text-sm font-medium">Until (empty: until you tell us)<DateField name="to" min={today} className={field} /></label></div>
            <label className="text-sm font-medium">Why<input name="reason" required minLength={3} maxLength={1000} className={field} /></label>
            <div><button className={btnLine}>Ask to take it offline</button></div></form>
        </Box>)}
      <p className="text-sm text-gray-600">Nightly price now: {p.price_cents > 0 ? money(p.price_cents) : 'not set'}.</p>
    </OwnerPage>
  );
}
