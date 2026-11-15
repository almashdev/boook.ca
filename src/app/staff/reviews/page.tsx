import { redirect } from 'next/navigation';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, when } from '@/features/portal/ui';
import { reviewAdd, reviewHide, reviewReply } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Row = { id: string; listing: string; listing_id: string; source: string; rating: number; cleanliness: number | null; accuracy: number | null; communication: number | null; location: number | null; body: string | null; author: string;
  status: string; hidden_reason: string | null; reply: string | null; at: string; number: string | null; replied_by: string | null; outside_url: string | null };
type Data = { rows: Row[]; listings: Array<{ id: string; title: string }>; summary: { count: number; average: number | null; unanswered_low: number } };
const SRC: Record<string, string> = { boook: 'BOOOK', google: 'Google', airbnb: 'Airbnb', vrbo: 'VRBO', other: 'Other site' };
// Every guest review, low ones without a reply first. Guests are asked the day after check-out; every review is
// published; an Admin hides one only when it breaks the rules, with the reason.
export default async function Reviews({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/reviews');
  if (!['admin', 'guest_support', 'operations', 'sales'].includes(staff.role)) redirect('/staff');
  const [sp, d] = await Promise.all([searchParams, door<Data>(staff, 'staff_read', 'reviews', {})]);
  const can = staff.role === 'guest_support' || staff.role === 'admin', back = '/staff/reviews';
  return (<>
    <Head title="Reviews" lead={`${d.summary.count} published${d.summary.average ? `, ${d.summary.average} of 5 on average` : ''}. ${d.summary.unanswered_low} low review${d.summary.unanswered_low === 1 ? '' : 's'} without a reply.`} />
    <Flash sp={sp} />
    <Card>{d.rows.length === 0 ? <Empty>No reviews yet. Guests are asked the day after they check out.</Empty> : <ul className="divide-y divide-[var(--line)]">{d.rows.map((r) => (
      <li key={r.id} className="py-3 text-sm">
        <p><strong>{r.rating} of 5</strong> for {r.listing}, by {r.author} ({SRC[r.source] ?? r.source}{r.number ? `, ${r.number}` : ''}), {when(r.at)} {r.status === 'hidden' && <Badge tone="warn">hidden</Badge>} {r.rating <= 3 && !r.reply && <Badge tone="gold">needs a reply</Badge>}</p>
        {(r.cleanliness || r.accuracy || r.communication || r.location) && <p className="text-xs text-[var(--text-2)]">Cleanliness {r.cleanliness ?? '-'}, as described {r.accuracy ?? '-'}, our team {r.communication ?? '-'}, location {r.location ?? '-'}</p>}
        {r.body && <p className="mt-1 whitespace-pre-line">{r.body}</p>}
        {r.outside_url && <p className="mt-1"><a href={r.outside_url} target="_blank" rel="noopener noreferrer" className="underline">See it on {SRC[r.source]}</a></p>}
        {r.hidden_reason && <p className="mt-1 text-[var(--text-2)]">Hidden: {r.hidden_reason}</p>}
        {r.reply && <p className="mt-1 border-l-2 border-[var(--accent)] pl-3">Our reply{r.replied_by ? ` (${r.replied_by})` : ''}: {r.reply}</p>}
        {can && <form action={reviewReply} className="grid gap-2 mt-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
          <label>{r.reply ? 'Change the public reply' : 'Public reply (everyone reads it on the place page)'}<textarea name="reply" required minLength={10} maxLength={1000} rows={2} defaultValue={r.reply ?? ''} className={input} /></label>
          <div><button className={btn2}>Post the reply</button></div></form>}
        {staff.role === 'admin' && <form action={reviewHide} className="flex flex-wrap gap-2 items-end mt-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
          {r.status === 'published' ? <><label className="text-sm">Rule it breaks<input name="reason" required minLength={5} maxLength={300} className={input} /></label><button className={btn2}>Hide it</button></>
            : <><input type="hidden" name="hide" value="false" /><button className={btn2}>Publish it again</button></>}</form>}
      </li>))}</ul>}</Card>
    {can && <Card title="Add a review from another site">
      <form action={reviewAdd} className="grid sm:grid-cols-3 gap-2 items-end"><input type="hidden" name="back" value={back} />
        <label className="text-sm">Property<select name="listing_id" required className={input}><option value="">Pick a property</option>{d.listings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
        <label className="text-sm">Where it was left<select name="source" className={input}><option value="google">Google</option><option value="airbnb">Airbnb</option><option value="vrbo">VRBO</option><option value="other">Other site</option></select></label>
        <label className="text-sm">Stars<select name="rating" className={input}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <label className="text-sm">Name shown on it<input name="author" required maxLength={60} className={input} /></label>
        <label className="text-sm">Link to the review<input name="url" type="url" required placeholder="https://" className={input} /></label>
        <label className="text-sm">Stay month<input name="stayed_on" type="date" className={input} /></label>
        <label className="text-sm sm:col-span-3">The words, as written<textarea name="body" maxLength={2000} rows={2} className={input} /></label>
        <div><button className={btn}>Add the review</button></div></form>
      <p className="text-xs text-[var(--text-2)] mt-2">Copy reviews word for word and keep the link. The place page shows where each one came from.</p></Card>}
  </>);
}
