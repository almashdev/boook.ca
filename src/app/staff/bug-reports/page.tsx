import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BUG_SEVERITY_LABEL, BUG_STATUS_LABEL } from '@almash/kit/bug-report';
import { btn2, Badge, btn, Card, Empty, Flash, Head, input, Table, when } from '@/features/portal/ui';
import { bugReportSet } from '@/server/actions/staff';
import { currentStaff, door, requireStaff } from '@/server/session';

export const metadata = { title: 'Bug reports', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
type Status = keyof typeof BUG_STATUS_LABEL;
type Log = { at: string; kind: string; msg: string; url?: string; status?: number };
type Row = { id: string; number: string; status: Status; severity: keyof typeof BUG_SEVERITY_LABEL; page_path: string; happened: string; created_at: string; reporter: { name: string } | null;
  expected?: string | null; steps?: string | null; context?: Record<string, unknown>; client_logs?: Log[]; screenshots?: Array<{ path: string }>; admin_notes?: string | null; fixed_in?: string | null };
const tone = (s: Status) => (s === 'new' ? 'gold' : s === 'triaged' ? 'dark' : 'plain');

// Report a bug (0081, kit bug-report): an Admin sees every report and sets its status; everyone else sees their own. ?id= opens one.
export default async function BugReports({ searchParams }: { searchParams: Promise<{ id?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  await requireStaff('/staff/bug-reports');
  const staff = (await currentStaff())!;
  const isAdmin = staff.role === 'admin';
  if (sp.id) {
    if (!/^[0-9a-f-]{36}$/.test(sp.id)) notFound();
    const b = await door<Row>(staff, 'staff_read', 'bug_reports', { id: sp.id }).catch(() => null);
    if (!b) notFound();
    return (<>
      <p className="mb-3 text-sm"><Link href="/staff/bug-reports" className={btn2}>All bug reports</Link></p>
      <Head title={b.number} lead={`${BUG_SEVERITY_LABEL[b.severity]}, from ${b.reporter?.name ?? 'staff'}, ${when(b.created_at)}, on ${b.page_path}`}><Badge tone={tone(b.status)}>{BUG_STATUS_LABEL[b.status]}</Badge></Head>
      <Flash sp={sp} />
      <Card title="What happened">
        <p className="whitespace-pre-wrap break-words text-sm">{b.happened}</p>
        {b.expected ? <p className="mt-3 whitespace-pre-wrap break-words text-sm"><b>Expected:</b> {b.expected}</p> : null}
        {b.steps ? <p className="mt-3 whitespace-pre-wrap break-words text-sm"><b>Steps:</b> {b.steps}</p> : null}
        {b.fixed_in ? <p className="mt-3 text-sm"><b>Fixed in:</b> {b.fixed_in}</p> : null}
        {b.screenshots?.length ? <div className="mt-3 flex flex-wrap gap-3">{b.screenshots.map((_, n) => (
          // eslint-disable-next-line @next/next/no-img-element
          <a key={n} href={`/api/bug-report?id=${b.id}&n=${n}`} target="_blank" rel="noreferrer"><img src={`/api/bug-report?id=${b.id}&n=${n}`} alt={`Picture ${n + 1} of ${b.number}`} loading="lazy" className="max-h-48 max-w-full border border-[var(--line)] object-contain" /></a>))}</div> : null}
      </Card>
      <Card title="Last errors in the browser">
        {b.client_logs?.length ? <div className="overflow-x-auto"><table className="text-sm"><tbody>{b.client_logs.map((l, i) => <tr key={i}><td className="whitespace-nowrap pr-3">{when(l.at)}</td><td className="pr-3">{l.kind}{l.status ? ` ${l.status}` : ''}</td><td className="break-words">{l.msg}</td></tr>)}</tbody></table></div> : <p className="text-sm text-[var(--text-2)]">None were recorded.</p>}
      </Card>
      <Card title="Browser"><pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(b.context ?? {}, null, 2)}</pre></Card>
      {isAdmin ? <Card title="Triage">
        <form action={bugReportSet} className="grid max-w-xl gap-3 text-sm">
          <input type="hidden" name="back" value={`/staff/bug-reports?id=${b.id}`} />
          <input type="hidden" name="id" value={b.id} />
          <label className="grid gap-1">Status <select name="status" defaultValue={b.status} className={input}>{Object.entries(BUG_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="grid gap-1">Notes <textarea name="note" defaultValue={b.admin_notes ?? ''} maxLength={8000} rows={3} className={input} /></label>
          <label className="grid gap-1">Fixed in <input name="fixed_in" maxLength={40} defaultValue={b.fixed_in ?? ''} className={input} /></label>
          <div><button className={btn}>Save</button></div>
        </form>
      </Card> : null}
    </>);
  }
  const r = await door<{ reports: Row[] }>(staff, 'staff_read', 'bug_reports', {});
  return (<>
    <Head title="Bug reports" lead={isAdmin ? 'Everything staff sent with Report a bug, newest first.' : 'The bugs you reported, newest first, and where each one stands.'} />
    {r.reports.length ? <Table head={['Report', 'How bad', 'What happened', 'Status', 'Sent']}>
      {r.reports.map((b) => <tr key={b.id} className="border-b border-[var(--line)] align-top"><td className="p-3"><Link href={`/staff/bug-reports?id=${b.id}`} className="font-medium underline rowlink">{b.number}</Link></td><td className="p-3">{BUG_SEVERITY_LABEL[b.severity]}</td><td className="p-3 break-words">{b.happened}</td><td className="p-3"><Badge tone={tone(b.status)}>{BUG_STATUS_LABEL[b.status]}</Badge></td><td className="p-3 whitespace-nowrap">{when(b.created_at)}</td></tr>)}
    </Table> : <Empty>No bug reports yet.</Empty>}
  </>);
}
