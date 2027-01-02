import { Photos } from '@/features/uploads/parts';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, words } from '@/features/portal/ui';
import { PhotoEdit } from '@/features/portal/PhotoEdit';
import { dollars } from '@/lib/money';
import { driveImport, listingReview, staffPhotoChange } from '@/server/actions/staff';
import { COVER_AUTO, COVER_BEST } from '@/lib/photo-edit';
import { amenities } from '@/lib/amenities';
import { door, requireStaff } from '@/server/session';

type Review = { id: string; title: string; status: string; review: string; review_note: string | null; submitted_at: string | null; address: string; city: string; property_type: string; description: string | null; bedrooms: number | null;
  beds: number | null; baths: number | null; max_guests: number; amenities: string[] | null; house_rules: string | null; price_cents: number; owner_min_cents: number | null; owner_max_cents: number | null; slug: string;
  owner_id: string | null; owner: string | null; blockers: string[]; cover_auto: boolean; photos: Array<{ id: string; cover: boolean; edit: string | null }>; similar: Array<{ id: string; title: string; status: string }> };

// The listing review: Operations check an owner's property, then publish it or send it back with what to change.
export default async function ListingReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/owners/listing/${id}`);
  const [sp, l, imports] = await Promise.all([searchParams, door<Review | null>(staff, 'staff_read', 'listing_review', { id }), door<Array<{ id: string; status: string; imported: number; skipped: number; error: string | null }>>(staff, 'staff_read', 'drive_imports', { listing_id: id })]);
  if (!l) notFound();
  const back = `/staff/owners/listing/${id}`, ops = staff.role === 'operations' || staff.role === 'admin';
  return (<>
    <Head title={l.title} lead={`${l.address}, ${l.city}. ${l.owner ? `Owner: ${l.owner}.` : 'BOOOK’s own place.'}`}>{l.owner_id && <Link href={`/staff/owners/${l.owner_id}`} className={btn2}>The owner</Link>}{staff.role === 'admin' && <Link href={`/admin/listings/${l.id}`} className={btn2}>Edit the listing</Link>}</Head>
    <Flash sp={sp} />
    <p className="mb-4"><Badge tone={l.status === 'live' ? 'dark' : 'gold'}>{l.status === 'live' ? 'live' : words(l.review)}</Badge></p>
    {l.similar.length > 0 && <Card title="Same address as another listing" warn><ul className="text-sm">{l.similar.map((x) => <li key={x.id}><Link className="underline" href={`/staff/owners/listing/${x.id}`}>{x.title}</Link> ({x.status})</li>)}</ul><p className="text-sm mt-1">Check it is not the same place listed twice before publishing.</p></Card>}
    <Card title="Details">
      <dl className="text-sm grid sm:grid-cols-2 gap-x-6 gap-y-1">{([['Kind', l.property_type], ['Bedrooms', l.bedrooms], ['Beds', l.beds], ['Bathrooms', l.baths], ['Sleeps', l.max_guests], ['Price', l.price_cents ? dollars(l.price_cents) : 'not set'],
        ['Owner lowest', l.owner_min_cents !== null ? dollars(l.owner_min_cents) : 'none'], ['Owner highest', l.owner_max_cents !== null ? dollars(l.owner_max_cents) : 'none'], ['Amenities', amenities(l.amenities ?? []).map((a) => a.label).join(', ') || 'none yet']] as Array<[string, unknown]>).map(([k, v]) => <div key={k} className="flex gap-2"><dt className="text-[var(--text-2)]">{k}:</dt><dd className="first-letter:uppercase">{String(v ?? '')}</dd></div>)}</dl>
      <p className="text-sm mt-3 whitespace-pre-wrap">{l.description}</p>
      {l.house_rules && <p className="text-sm mt-3 whitespace-pre-wrap"><strong>House rules:</strong> {l.house_rules}</p>}
    </Card>
    <Card title={`Photos (${l.photos.length})`}>
      {ops && l.photos.length > 1 && (l.cover_auto ? <p className="text-sm text-[var(--text-2)] mb-3" data-testid="cover-auto">{COVER_AUTO}</p>
        : <form action={staffPhotoChange} className="mb-3"><input type="hidden" name="listing_id" value={l.id} /><input type="hidden" name="photo_id" value={l.photos[0]!.id} /><input type="hidden" name="back" value={back} /><button name="action" value="best" className={btn2}>{COVER_BEST}</button></form>)}
      <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">{l.photos.map((p, i) => <li key={p.id} className="border border-[var(--line)] p-1 has-[details[open]]:col-span-2">
        <Image unoptimized width={320} height={240} src={`/api/photos/${p.id}${p.edit ? `?v=${p.edit}` : ''}`} alt={`${l.title}, photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
        {ops && <form action={staffPhotoChange} className="flex flex-wrap items-center gap-1 mt-1 text-xs [&>button]:min-h-11 [&>button]:px-1"><input type="hidden" name="listing_id" value={l.id} /><input type="hidden" name="photo_id" value={p.id} /><input type="hidden" name="back" value={back} />
          {p.cover ? <Badge tone="gold">cover</Badge> : <button name="action" value="cover" className="underline">Make cover</button>}{i > 0 && <button name="action" value="up" className="underline">Earlier</button>}{i < l.photos.length - 1 && <button name="action" value="down" className="underline">Later</button>}<button name="action" value="remove" className="underline">Remove</button><button name="action" value="original" className="underline">Use the original</button><button name="action" value="standard" className="underline">Standardise again</button>{p.edit && <button name="action" value="undo" className="underline">Undo edit</button>}</form>}
        {ops && <PhotoEdit action="/api/staff/photo-edit" listingId={l.id} photoId={p.id} />}</li>)}</ul>
      {ops && <Photos queue="staff" group={`listing:${l.id}`} sender="listing" args={{ listing_id: l.id }} label="Add photos" max={100} already={l.photos.length} />}
      {ops && <form action={driveImport} className="flex flex-wrap gap-2 items-end mt-3"><input type="hidden" name="listing_id" value={l.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm grow">Or bring them in from a shared Google Drive folder<input name="link" type="url" inputMode="url" required placeholder="https://drive.google.com/drive/folders/..." className={input} /></label><button className={btn2}>Import from Drive</button></form>}
      {imports.length > 0 && <ul className="mt-2 text-sm text-[var(--text-2)]">{imports.slice(0, 3).map((d) => <li key={d.id}>Drive import {words(d.status)}{d.status === 'done' ? `: ${d.imported} added${d.skipped ? `, ${d.skipped} skipped` : ''}` : d.error ? `: ${d.error}` : ''}</li>)}</ul>}
    </Card>
    {ops && l.owner_id && l.status !== 'live' && <Card title="Decide">
      {l.blockers.length > 0 && <p className="text-sm mb-2">Missing: {l.blockers.join('; ')}.</p>}
      <div className="flex flex-wrap gap-4 items-end">
        <form action={listingReview}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="decision" value="publish" /><input type="hidden" name="back" value={back} /><button className={btn}>Publish it</button></form>
        <form action={listingReview} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="decision" value="changes" /><input type="hidden" name="back" value={back} />
          <label className="text-sm">What to change (the owner reads it)<input name="note" required minLength={5} className={input} /></label><button className={btn2}>Ask for changes</button></form>
      </div></Card>}
  </>);
}
