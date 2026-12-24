import Link from 'next/link';
import { redirect } from 'next/navigation';
import { readIssues, type DataIssue } from '@almash/kit/data-checks';
import { Badge, Card, Empty, Flash, Head, when, words } from '@/features/portal/ui';
import { AnswerForms, RemindForm } from '@/features/portal/DataChecks';
import { door, requireStaff } from '@/server/session';

type Data = { owners: Array<{ id: string; name: string; status: string; issues: DataIssue[] }>; guests: Array<{ id: string; name: string; booking_id: string; number: string; check_in: string; issues: DataIssue[] }>;
  stays: Array<{ id: string; number: string; place: string; check_in: string; check_out: string; status: string; issues: DataIssue[] }>; swept: { at: string; stays: number; issues: number; opened: number; closed: number } | null };
const back = '/staff/data-checks';

function Issue({ issue, subjectId }: { issue: DataIssue; subjectId: string }) {
  return (<div className="grid gap-2">
    <p className="text-sm"><Badge tone={issue.severity === 'blocking' ? 'warn' : 'gold'}>{issue.severity === 'blocking' ? 'must fix' : 'check'}</Badge> <strong>{issue.label}.</strong> {issue.message} <span className="text-[var(--text-2)]">{issue.fix}</span></p>
    {issue.severity === 'blocking' ? <p className="text-sm font-semibold">Must be fixed: it cannot be put off.</p> : <div className="flex flex-wrap items-end gap-2"><AnswerForms issue={issue} subjectId={subjectId} back={back} /></div>}
  </div>);
}

// Every open data check (REQ-029): owners and guests with a stay coming whose record has something wrong (owners newest first, guests by check-in).
export default async function DataChecks({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff(back);
  if (staff.role === 'crew') redirect('/staff');
  const [sp, d] = await Promise.all([searchParams, door<Data>(staff, 'staff_read', 'data_checks', {})]);
  return (<>
    <Head title="Data checks" lead="Records with something wrong: a missing agreement or payout account, a phone or name to fix, an address outside Ontario. Fix it, put a warning off, or email the person what to fix." />
    <Flash sp={sp} />
    <Card title={`Stays (${d.stays.length})`}>
      <p className="text-sm mb-3 text-[var(--text-2)]">Dates that clash, payments that do not add up, holds, signatures, turnovers and offers past their end.{d.swept ? ` Checked for everyone each night; the last time was ${when(d.swept.at)}: ${d.swept.opened} new To dos, ${d.swept.closed} closed.` : ' Checked for everyone each night, with a To do for each problem.'}</p>
      {d.stays.length === 0 ? <Empty>Every stay adds up.</Empty> : <ul className="grid gap-4" data-testid="dc-stays">{d.stays.map((k) => (
        <li key={k.id} className="grid gap-3 border-b border-[var(--line)] pb-4"><p><Link className="underline font-semibold" href={`/staff/requests/${k.id}`}>{k.number}</Link>, {k.place}, {k.check_in} to {k.check_out} ({words(k.status)})</p>
          {readIssues(k.issues).map((i) => <Issue key={i.key} issue={i} subjectId={k.id} />)}</li>))}</ul>}
    </Card>
    <Card title={`Owners (${d.owners.length})`}>
      {d.owners.length === 0 ? <Empty>Every owner record is in order.</Empty> : <ul className="grid gap-4" data-testid="dc-owners">{d.owners.map((o) => (
        <li key={o.id} className="grid gap-3 border-b border-[var(--line)] pb-4"><p><Link className="underline font-semibold" href={`/staff/owners/${o.id}`}>{o.name}</Link> ({o.status})</p>
          {readIssues(o.issues).map((i) => <Issue key={i.key} issue={i} subjectId={o.id} />)}
          <RemindForm subject="owner" subjectId={o.id} back={back} label="Email the owner what to fix" /></li>))}</ul>}
    </Card>
    <Card title={`Guests with a stay coming (${d.guests.length})`}>
      {d.guests.length === 0 ? <Empty>Every guest with a stay coming has a phone and a full name.</Empty> : <ul className="grid gap-4" data-testid="dc-guests">{d.guests.map((g) => (
        <li key={g.id} className="grid gap-3 border-b border-[var(--line)] pb-4"><p><Link className="underline font-semibold" href={`/staff/requests/${g.booking_id}`}>{g.name}</Link>, stay {g.number} from {g.check_in}</p>
          {readIssues(g.issues).map((i) => <Issue key={i.key} issue={i} subjectId={g.id} />)}
          <RemindForm subject="guest" subjectId={g.id} back={back} label="Email the guest what to fix" /></li>))}</ul>}
    </Card>
  </>);
}
