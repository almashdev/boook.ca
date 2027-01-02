import Link from 'next/link';
import { Badge, Card, Empty, Head, Table, btn2, when, Rows } from '@/features/portal/ui';
import { todoClose, todoSnooze } from '@/server/actions/staff';
import { datesInWords } from '@/lib/clock';
import { door, requireStaff } from '@/server/session';

type Open = { id: string; kind: string; title: string; detail: string | null; role: string | null; url: string | null; priority: number; due: string | null; created_at: string; snoozed_until: string | null; assignee: string | null; waits_for: string | null };
type Done = { id: string; title: string; role: string | null; done_at: string; closed_note: string | null };
const ROLE: Record<string, string> = { admin: 'Admin', sales: 'Sales', guest_support: 'Guest support', operations: 'Operations', finance: 'Finance' };
const PRIORITY = ['', 'Urgent', 'Normal', 'Low'];
// Every open task in one place, grouped by who should do it, mine and my role first. Done closes it; Snooze hides it for a day.
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const staff = await requireStaff('/staff/tasks');
  const { role } = await searchParams;
  const t = await door<{ open: Open[]; done: Done[] }>(staff, 'staff_read', 'tasks');
  const mine = role === 'all' ? null : (role && ROLE[role] ? role : staff.role);
  const open = t.open.filter((d) => !mine || d.role === mine || d.role === null);
  const groups = [...new Set(open.map((d) => d.role ?? 'any'))];
  return (<>
    <Head title="Tasks" lead="Urgent first. Close a task when it is done. Snooze hides it for a day.">
      <Link href="/staff/tasks?role=all" className={btn2}>Everyone</Link><Link href="/staff/tasks" className={btn2}>My role</Link>
    </Head>
    {open.length === 0 ? <Empty>No open tasks{mine ? ` for ${ROLE[mine] ?? mine}` : ''}. Good work.</Empty> : groups.map((g) => (
      <Card key={g} title={`${g === 'any' ? 'Anyone' : (ROLE[g] ?? g)} (${open.filter((d) => (d.role ?? 'any') === g).length})`}>
        <Table head={['Task', 'Priority', 'Added', 'Owner', '']} list={{ id: `tasks-${g}` }}>{open.filter((d) => (d.role ?? 'any') === g).map((d) => (
          <tr key={d.id} className="border-b border-[var(--line)]">
            <td className="p-3 font-medium">{d.url ? <Link href={d.url} className="underline rowlink">{datesInWords(d.title)}</Link> : datesInWords(d.title)}{d.detail && <span className="block font-normal text-[var(--text-2)]">{datesInWords(d.detail)}</span>}{d.waits_for && <span className="block text-xs text-[var(--text-2)]">Closes by itself when {d.waits_for}.</span>}{d.snoozed_until && new Date(d.snoozed_until) > new Date() && <span className="block text-xs text-[var(--text-2)]">Snoozed until {when(d.snoozed_until)}</span>}</td>
            <td className="p-3"><Badge tone={d.priority === 1 ? 'warn' : 'plain'}>{PRIORITY[d.priority] ?? 'Normal'}</Badge></td>
            <td className="p-3 whitespace-nowrap">{when(d.created_at)}{d.due && <span className="block text-xs text-[var(--text-2)]">Due {datesInWords(d.due)}</span>}</td>
            <td className="p-3">{d.assignee ?? 'Nobody yet'}</td>
            <td className="p-3"><span className="flex flex-wrap gap-2">
              {d.waits_for ? null : <form action={todoClose}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value="/staff/tasks" /><button className={btn2}>Done</button></form>}
              <form action={todoSnooze}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value="/staff/tasks" /><button className={btn2}>Snooze a day</button></form></span></td></tr>))}</Table></Card>))}
    <Card title="Done in the last 7 days">{t.done.length === 0 ? <Empty>Nothing closed yet this week.</Empty> : <Rows id="tasks-done" list={{ order: 'newest' }} className="divide-y divide-[var(--line)] text-sm">{t.done.map((d) => <li key={d.id} className="py-2">{datesInWords(d.title)} <span className="text-[var(--text-2)]">closed {when(d.done_at)}{d.closed_note ? `: ${d.closed_note}` : ''}</span></li>)}</Rows>}</Card>
  </>);
}
