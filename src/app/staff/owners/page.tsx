import Link from 'next/link';
import { Badge, btn, Card, Empty, Flash, Head, input, Table, when, words, Rows } from '@/features/portal/ui';
import { ownerApprove } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Owners = { owners: Array<{ id: string; name: string; email: string; company: string | null; status: string; created_at: string; live: number; drafts: number; signed: boolean; fee_pct: number }>;
  applications: Array<{ id: string; name: string | null; email: string | null; phone: string | null; status: string; detail: Record<string, string>; message: string | null; at: string; assignee: string | null }>;
  review: Array<{ id: string; title: string; submitted_at: string; owner: string }> };

// Property owners: applications to call (Sales), properties sent for review (Operations), and every owner.
export default async function OwnersPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/owners');
  const [sp, o] = await Promise.all([searchParams, door<Owners>(staff, 'staff_read', 'owners')]);
  const sales = staff.role === 'sales' || staff.role === 'admin';
  return (<>
    <Head title="Owners" lead="Applications, properties to review and every property owner." />
    <p className="text-sm mb-4"><Link className="underline" href="/staff/owners/onboarding">Owner onboarding board: every property step by step</Link></p>
    <Flash sp={sp} />
    <Card title={`Applications (${o.applications.length})`}>
      {o.applications.length === 0 ? <Empty>No open applications. They arrive from the list your property page.</Empty> : (
        <Rows id="owner-applications" className="grid gap-3">{o.applications.map((a) => (
          <li key={a.id} className="border border-[var(--line)] p-3 grid gap-2">
            <div className="flex flex-wrap justify-between gap-2"><span className="font-semibold"><Link className="underline" href={`/staff/leads/${a.id}`}>{a.name ?? 'No name'}</Link> <Badge>{words(a.status)}</Badge></span><span className="text-sm text-[var(--text-2)]">{when(a.at)}{a.assignee ? `, ${a.assignee}` : ''}</span></div>
            <p className="text-sm">{[a.detail.handed_in_by && `Handed in by the partner ${a.detail.handed_in_by}`, a.detail.city && `City: ${a.detail.city}`, a.detail.properties && `Properties: ${a.detail.properties}`, a.detail.listed && `Listed now: ${a.detail.listed}`].filter(Boolean).join('. ')}{a.message ? `. ${a.message}` : ''}</p>
            {sales && <form action={ownerApprove} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="lead_id" value={a.id} /><input type="hidden" name="back" value="/staff/owners" />
              <label className="text-sm">Company (optional)<input name="company" className={input} /></label><button className={btn}>Make the owner account</button></form>}
          </li>))}</Rows>)}
      {sales && <details className="mt-4"><summary className="cursor-pointer text-sm font-medium">Add an owner who did not apply online</summary>
        <form action={ownerApprove} className="grid sm:grid-cols-2 gap-2 mt-3"><input type="hidden" name="back" value="/staff/owners" />
          <label className="text-sm">Name<input name="name" required className={input} /></label><label className="text-sm">Email<input name="email" type="email" required className={input} /></label>
          <label className="text-sm">Phone<input name="phone" type="tel" className={input} /></label><label className="text-sm">Company<input name="company" className={input} /></label>
          <div><button className={btn}>Make the owner account</button></div></form></details>}
    </Card>
    <Card title={`Properties to review (${o.review.length})`}>
      {o.review.length === 0 ? <Empty>Nothing waiting.</Empty> : <Rows id="owner-review" className="grid gap-2">{o.review.map((r) => <li key={r.id}><Link className="underline font-medium" href={`/staff/owners/listing/${r.id}`}>{r.title}</Link> from {r.owner}, sent {when(r.submitted_at)}</li>)}</Rows>}
    </Card>
    <Card title={`Owners (${o.owners.length})`}>
      {o.owners.length === 0 ? <Empty>No owners yet.</Empty> : (
        <Table head={['Owner', 'Status', 'Live', 'Drafts', 'Agreement', 'Fee', 'Since']}>{o.owners.map((w) => (
          <tr key={w.id} className="border-b border-[var(--line)]"><td className="p-3"><Link className="underline" href={`/staff/owners/${w.id}`}>{w.name}</Link>{w.company ? `, ${w.company}` : ''}</td><td className="p-3"><Badge>{w.status}</Badge></td>
            <td className="p-3">{w.live}</td><td className="p-3">{w.drafts}</td><td className="p-3">{w.signed ? 'Signed' : 'Not signed'}</td><td className="p-3">{w.fee_pct}%</td><td className="p-3 whitespace-nowrap">{when(w.created_at)}</td></tr>))}</Table>)}
    </Card>
  </>);
}
