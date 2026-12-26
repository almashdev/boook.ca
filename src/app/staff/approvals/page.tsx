import Link from 'next/link';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, when, Rows } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { offlineDecide, refundDecide } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type A = { refunds: Array<{ id: string; booking_id: string; number: string; amount_cents: number; note: string | null; asked_by: string; mine: boolean; at: string; paid_cents: number }>;
  offline: Array<{ id: string; listing_id: string; listing: string; from: string; to: string | null; reason: string; at: string; owner: string | null; stays: Array<{ id: string; number: string; check_in: string; status: string }> }>;
  recent: Array<{ what: string; status: string; by: string | null; at: string }> };
// What waits for an Admin: refunds above the Finance limit (never the Admin who asked) and owners' offline requests.
export default async function Approvals({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/approvals');
  const [sp, a] = await Promise.all([searchParams, door<A>(staff, 'staff_read', 'approvals')]);
  return (<>
    <Head title="Approvals" lead="Refunds above the Finance limit and owners asking to take a property offline." />
    <Flash sp={sp} />
    <Card title={`Refunds (${a.refunds.length})`}>
      {a.refunds.length === 0 ? <Empty>No refunds waiting.</Empty> : <Rows id="refunds" className="grid gap-3">{a.refunds.map((r) => <li key={r.id} className="border border-[var(--line)] p-3">
        <p><strong>{dollars(r.amount_cents, true)}</strong> on <Link className="underline" href={`/staff/requests/${r.booking_id}`}>{r.number}</Link> (received {dollars(r.paid_cents, true)}), asked by {r.asked_by} {when(r.at)}</p>
        {r.note && <p className="text-sm">{r.note}</p>}
        {r.mine ? <p className="text-sm mt-2">You asked for this one or lowered the price, so another Admin decides it.</p> : <div className="flex flex-wrap gap-3 mt-2 items-end">
          <form action={refundDecide}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="true" /><input type="hidden" name="amount_cents" value={r.amount_cents} /><input type="hidden" name="back" value="/staff/approvals" /><button className={btn}>Approve and send</button></form>
          <form action={refundDecide} className="flex gap-2 items-end"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="false" /><input type="hidden" name="back" value="/staff/approvals" /><label className="text-sm">Why not<input name="reason" required minLength={3} className={input} /></label><button className={btn2}>Decline</button></form></div>}
      </li>)}</Rows>}
    </Card>
    <Card title={`Take a property offline (${a.offline.length})`}>
      {a.offline.length === 0 ? <Empty>No requests waiting.</Empty> : <Rows id="offline" className="grid gap-3">{a.offline.map((r) => <li key={r.id} className="border border-[var(--line)] p-3">
        <p><Link className="underline font-semibold" href={`/staff/owners/listing/${r.listing_id}`}>{r.listing}</Link>{r.owner ? ` (${r.owner})` : ''}: {r.from} to {r.to ?? 'further notice'}</p><p className="text-sm">{r.reason}</p>
        <p className="text-sm mt-1">{r.stays.length === 0 ? 'No stays on these dates.' : `Stays on these dates, to move or cancel after approval: ${r.stays.map((k) => k.number).join(', ')}.`}</p>
        <div className="flex flex-wrap gap-3 mt-2 items-end">
          <form action={offlineDecide}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="true" /><input type="hidden" name="back" value="/staff/approvals" /><button className={btn}>Approve</button></form>
          <form action={offlineDecide} className="flex gap-2 items-end"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="false" /><input type="hidden" name="back" value="/staff/approvals" /><label className="text-sm">Why not (the owner reads it)<input name="note" required minLength={5} className={input} /></label><button className={btn2}>Decline</button></form></div>
      </li>)}</Rows>}
    </Card>
    <Card title="Decided in the last 30 days">{a.recent.length === 0 ? <Empty>Nothing yet.</Empty> : <Rows id="decided" list={{ order: 'newest' }} className="text-sm grid gap-1">{a.recent.map((r, i) => <li key={i}>{when(r.at)}: {r.what} <Badge>{r.status}</Badge>{r.by ? ` by ${r.by}` : ''}</li>)}</Rows>}</Card>
  </>);
}
