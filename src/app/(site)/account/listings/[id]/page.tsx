import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SaidOnce } from '@almash/kit/ui/said';
import { box, DetailFields, field, Frame, gold, ListingFields, Notes, PageFull, plain, statusWord, type MyBusiness } from '@/features/supply/account';
import { CloseDays } from '@/features/supply/CloseDays';
import { dayRange } from '@/lib/dates';
import { addNights } from '@/lib/quote-nudge';
import { torontoToday } from '@/lib/toronto-day';
import { rpc } from '@/lib/db/repo';
import { daysBlock, daysFree, listingSaveMine, listingState, photoDropMine, sitePhotosOffMine } from '@/server/actions/supply';
import { requireGuest } from '@/server/guest';

export const metadata = { title: 'Edit your listing', robots: { index: false, follow: false } };

export default async function EditListing({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; new?: string; error?: string }> }) {
  const { id } = await params, g = await requireGuest(`/account/listings/${id}`);
  const [m, sp] = await Promise.all([rpc<{ businesses: MyBusiness[] }>('supply_mine', { p_session: g.session }), searchParams]);
  const b = m.businesses.find((x) => x.items.some((y) => y.id === id)), i = b?.items.find((x) => x.id === id);
  if (!b || !i) notFound();
  const hid = <input type="hidden" name="id" value={i.id} />;
  return (<Frame>
    <p className="text-sm mb-2"><Link href="/account/listings" className="underline">Your listings</Link> / Edit</p>
    <h1 className="text-3xl font-bold mb-1 [overflow-wrap:anywhere]">{i.title}</h1><p className="text-gray-700 mb-6">{statusWord(i.status, i.kind, i.partner)}</p>
    {sp.ok && <SaidOnce text="Saved." params={['ok']} />}
    {sp.new && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">We have it. Add photos now: we check the listing and email you when it is {i.kind === 'car' ? 'with our car partner' : 'on the site'}.</p>}
    <Notes sp={sp} />
    <PageFull i={i} business={b.id} />
    <section id="photos" className={`${box} mb-6`}><h2 className="text-xl font-semibold mb-3">Photos ({i.photos.length} of 20)</h2>
      {i.photos.length > 0 && <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">{i.photos.map((p, n) => (<li key={p.id}>{/* eslint-disable-next-line @next/next/no-img-element -- a private photo served by our own route */}
        <img src={`/api/supply-photo/${p.id}`} alt={`Photo ${n + 1}`} width={240} height={160} className="w-full aspect-[3/2] object-cover" /><form action={photoDropMine}>{hid}<input type="hidden" name="photo" value={p.id} /><button className="text-sm underline py-2">Remove photo {n + 1}</button></form></li>))}</ul>}
      {!!i.site_photos?.length && <div className="mb-4"><p className="text-sm mb-3">Your page shows these photos from your own website. They stop when you add your first photo here.</p>
        <ul className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3">{i.site_photos.map((p, n) => (<li key={p}>{/* eslint-disable-next-line @next/next/no-img-element -- loaded from the business's own website, never stored by us */}
          <img src={p} alt={`Photo ${n + 1} of your website`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" width={160} height={107} className="w-full aspect-[3/2] object-cover" /></li>))}</ul>
        <form action={sitePhotosOffMine}>{hid}<button className={plain}>Remove my website&apos;s photos</button></form></div>}
      {i.photos.length < 20 && <form action="/api/account/listing-photo" method="post" encType="multipart/form-data" className="grid gap-3"><input type="hidden" name="item_id" value={i.id} /><label className="text-sm font-medium">Add photos (JPG or PNG, up to 12 MB each)<input type="file" name="photos" accept="image/jpeg,image/png" multiple required className={field} /></label><div><button className={plain}>Add these photos</button></div></form>}
    </section>
    <form id="details" action={listingSaveMine} className={`${box} grid gap-4 mb-6`}><h2 className="text-xl font-semibold">Details</h2>{hid}<ListingFields i={i} />{i.kind !== 'car' && <DetailFields i={i} />}<div><button className={gold}>Save</button></div></form>
    <section id="calendar" className={`${box} mb-6`}><h2 className="text-xl font-semibold mb-3">Days that are taken</h2>
      {i.holds.length ? <ul className="divide-y divide-gray-200 border-y border-gray-200 mb-4">{i.holds.map((h) => (<li key={h.id} className="py-2 flex items-center justify-between gap-3 text-sm"><span>{dayRange(h.from, h.to)}{h.booked ? ', booked here' : ''}</span>{!h.booked && <form action={daysFree}>{hid}<input type="hidden" name="hold" value={h.id} /><button className="underline min-h-11 px-2">Free these days</button></form>}</li>))}</ul> : <p className="text-gray-600 mb-4">Every day is free.</p>}
      <form action={daysBlock} >{hid}<CloseDays key={i.holds.map((h) => h.id).join()} taken={i.holds.map((h) => [h.from, addNights(h.to, 1)])} today={torontoToday()} field={field} /><button className={`${plain} mt-3`}>Close these days</button></form>
    </section>
    <section className={`${box} flex flex-wrap gap-3`}><h2 className="sr-only">Show, hide or remove</h2>
      {i.status === 'live' && i.kind !== 'car' && <form action={listingState}>{hid}<button name="do" value="hide" className={plain}>Hide it for now</button></form>}
      {i.status === 'hidden' && <form action={listingState}>{hid}<button name="do" value="show" className={plain}>Put it back on the site</button></form>}
      <details><summary className={`${plain} cursor-pointer`}>Remove this listing</summary><form action={listingState} className="mt-3">{hid}<p className="text-sm mb-2">It goes off the site and off your list.</p><button name="do" value="remove" className="px-4 py-2.5 border border-red-600 text-red-700 text-sm font-medium min-h-11">Remove it</button></form></details>
    </section>
  </Frame>);
}
