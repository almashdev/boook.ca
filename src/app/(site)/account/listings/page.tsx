import { interestWords } from '@/features/supply/page-words';
import Link from 'next/link';
import { SaidOnce } from '@almash/kit/ui/said';
import { box, field, Frame, gold, Notes, PageFull, plain, statusWord, type MyBusiness, type MyRequest } from '@/features/supply/account';
import { placeText, priceText } from '@/features/supply/words';
import { dayRange } from '@/lib/dates';
import { rpc } from '@/lib/db/repo';
import { businessSaveMine, requestAnswer } from '@/server/actions/supply';
import { requireGuest } from '@/server/guest';

export const metadata = { title: 'Your listings', robots: { index: false, follow: false } };

// A business's own desk: the requests that wait for an answer first, then its page and its listings.
export default async function ListingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; claimed?: string; error?: string }> }) {
  const g = await requireGuest('/account/listings');
  const [m, sp] = await Promise.all([rpc<{ businesses: MyBusiness[]; requests: MyRequest[] }>('supply_mine', { p_session: g.session }), searchParams]);
  const open = m.requests.filter((r) => r.open), old = m.requests.filter((r) => !r.open);
  const ANSWER: Record<string, string> = { yes: 'You said yes', no: 'You said no', late: 'No answer in time', taken: 'Someone else took it' };
  const line = (r: MyRequest) => `${dayRange(r.from, r.to)}${r.guests ? `, ${r.guests} ${r.guests === 1 ? 'person' : 'people'}` : ''}`;
  return (<Frame>
    <p className="text-sm mb-2"><Link href="/account" className="underline">Your account</Link> / Listings</p>
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6"><h1 className="text-3xl font-bold">Your listings</h1><Link href="/account/listings/new" className={gold}>Add a listing</Link></div>
    {sp.ok && <SaidOnce text="Saved." params={['ok']} />}
    {sp.claimed && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">Welcome. This page is yours now. Add photos and a price first: pages with both get the most requests.</p>}
    <Notes sp={sp} />
    <section id="requests" className="mb-8"><h2 className="text-xl font-semibold mb-3">Requests{open.length ? ` (${open.length} to answer)` : ''}</h2>
      {m.requests.length === 0 && <p className="bg-white border border-dashed border-gray-300 p-5 text-gray-600">No requests yet. We email you the moment someone asks for dates.</p>}
      <ul className="grid gap-3">{open.map((r) => (
        <li key={r.ask_id} className={box}><p className="font-semibold">{r.item}</p><p className="text-sm text-gray-700">{r.number}: {line(r)}</p>{r.message && <p className="text-sm mt-2 whitespace-pre-line">{r.message}</p>}
          <form action={requestAnswer} className="grid gap-3 mt-3"><input type="hidden" name="ask" value={r.ask_id} />
            <label className="text-sm font-medium">A note to them (optional)<textarea name="note" rows={2} maxLength={1000} className={field} /></label>
            <div className="flex flex-wrap gap-3"><button name="answer" value="yes" className={gold}>Yes, we can do it</button><button name="answer" value="no" className={plain}>No, not these dates</button></div>
            <p className="text-xs text-gray-600">After a yes, our team sends them the price and how to pay, then confirms with you.</p></form></li>))}
        {old.map((r) => (<li key={r.ask_id} className={box}><p className="font-semibold">{r.item}</p><p className="text-sm text-gray-700">{r.number}: {line(r)}. {ANSWER[r.answer ?? ''] ?? 'Closed'}.</p></li>))}</ul>
    </section>
    {m.businesses.some((b) => b.interest?.length) && <section id="interest" className="mb-8"><h2 className="text-xl font-semibold mb-3">Interest in your listings</h2>
      <ul className="grid gap-3">{m.businesses.flatMap((b) => b.interest ?? []).map((x) => <li key={x.id} className={box}><p className="font-semibold">{x.item}</p><p className="text-sm text-gray-700">{interestWords(x)}</p></li>)}</ul></section>}
    {m.businesses.length === 0 && <p className="bg-white border border-dashed border-gray-300 p-5 text-gray-600">You have no listing yet. <Link href="/account/listings/new" className="underline">Add your first one</Link>: it is free.</p>}
    {m.businesses.map((b) => (
      <section key={b.id} className={`${box} mb-6`}><h2 className="text-xl font-semibold [overflow-wrap:anywhere]">{b.name}</h2><p className="text-sm text-gray-600 mb-4">{placeText(b.town, b.region)}{b.status === 'listed' && b.items.some((i) => i.status === 'live' && i.kind !== 'car') && <>. <Link href={`/find/b/${b.slug}`} className="underline">See the page</Link></>}</p>
        <ul className="divide-y divide-gray-200 border-y border-gray-200 mb-4">{b.items.map((i) => (<li key={i.id} className="py-3 flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">{i.title}</p><p className="text-sm text-gray-600">{[statusWord(i.status, i.kind, i.partner), priceText(i.price_cents, i.price_unit) ?? 'No price yet', `${i.photos.length} photo${i.photos.length === 1 ? '' : 's'}`].join(', ')}</p><PageFull i={i} business={b.id} short /></div><Link href={`/account/listings/${i.id}`} className={plain}>Edit, photos and calendar</Link></li>))}</ul>
        <details id={`about-${b.id}`} open={!b.about} className="scroll-mt-24"><summary className="cursor-pointer font-medium py-2">Business name, website and description</summary>
          <form action={businessSaveMine} className="grid gap-3 mt-3"><input type="hidden" name="id" value={b.id} />
            <label className="text-sm font-medium">Name<input name="name" required maxLength={160} defaultValue={b.name} className={field} /></label>
            <label className="text-sm font-medium">Website (optional)<input name="website" type="url" defaultValue={b.website ?? ''} placeholder="https://" className={field} /></label>
            <label className="text-sm font-medium">About you or the business<textarea name="about" rows={5} maxLength={4000} defaultValue={b.about ?? ''} className={field} /></label>
            <div><button className={plain}>Save</button></div></form></details>
      </section>))}
  </Frame>);
}
