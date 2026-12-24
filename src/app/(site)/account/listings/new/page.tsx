import Link from 'next/link';
import { box, field, Frame, gold, ListingFields, Notes, RegionOptions, type MyBusiness } from '@/features/supply/account';
import { rpc } from '@/lib/db/repo';
import { listingSaveMine } from '@/server/actions/supply';
import { requireGuest } from '@/server/guest';

export const metadata = { title: 'Add a listing', robots: { index: false, follow: false } };

export default async function NewListing({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const g = await requireGuest('/account/listings/new');
  const [m, sp] = await Promise.all([rpc<{ businesses: MyBusiness[] }>('supply_mine', { p_session: g.session }), searchParams]);
  const mine = m.businesses, label = 'text-sm font-medium';
  return (<Frame>
    <p className="text-sm mb-2"><Link href="/account/listings" className="underline">Your listings</Link> / New</p>
    <h1 className="text-3xl font-bold mb-2">Add a listing</h1>
    <p className="text-gray-700 mb-6">It is free. We check each new listing, usually within a day, and email you when it is on the site. You add photos on the next page.</p>
    <Notes sp={sp} />
    <form action={listingSaveMine} className={`${box} grid gap-4`}>
      <label className={label}>What is it<select name="kind" required defaultValue="" className={field}><option value="" disabled>Pick one</option><option value="stay">A place to stay</option><option value="boat">A boat</option><option value="jet_ski">A jet ski</option><option value="chauffeur">A chauffeur service</option><option value="car">A car</option></select></label>
      {mine.length > 0 && <label className={label}>Add it to<select name="business_id" defaultValue={mine[0]!.id} className={field}>{mine.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}<option value="">A new name or place (fill in below)</option></select></label>}
      <fieldset className="grid gap-4 border-l-2 border-gray-200 pl-4"><legend className="text-sm text-gray-600 mb-2">{mine.length ? 'Only for a new name or place' : 'Who and where'}</legend>
        <label className={label}>Business name, or your first name<input name="business" maxLength={160} required={!mine.length} className={field} /></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className={label}>Town<input name="town" maxLength={80} required={!mine.length} className={field} /></label><label className={label}>Province<select name="region" defaultValue="ON" className={field}><RegionOptions /></select></label></div>
        <label className={label}>Website (optional)<input name="website" type="url" placeholder="https://" className={field} /></label></fieldset>
      <ListingFields />
      <label className="flex gap-3 text-sm items-start"><input type="checkbox" name="share_ok" className="mt-1 size-5" /><span>Only for a car: I agree that you send it to CarmaCars.ca, the partner that rents out every car on this site. Their team contacts me to approve it.</span></label>
      <div><button className={gold}>Add the listing</button></div>
    </form>
  </Frame>);
}
