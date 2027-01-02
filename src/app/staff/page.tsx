import Link from 'next/link';
import { Bell, Clock3, Inbox, ListChecks, UserRoundX, Users } from 'lucide-react';
import { TodayHero } from '@almash/kit/ui/today';
import '@almash/kit/ui/today.css';
import { mayOpen } from '@/features/portal/nav';
import { Badge, btn2, Card, Empty, Flash, when } from '@/features/portal/ui';
import { datesInWords } from '@/lib/clock';
import { todoWords } from '@/lib/today-head';
import { alertsRead, todoClose, todoSnooze } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Today = { counts: Record<string, number>; todos: Array<{ id: string; kind: string; title: string; detail: string | null; url: string | null; priority: number; created_at: string; waits_for: string | null }>; alerts: Array<{ id: string; tier: string; title: string; body: string | null; url: string; created_at: string }> };
export default async function TodayPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff');
  // its own fallback: a read that fails (the database busy) leaves the page up and says so (the reference platform's Release 46)
  const got = await door<Today>(staff, 'staff_read', 'today').catch(() => null);
  const t: Today = got ?? { counts: {}, todos: [], alerts: [] };
  const urgent = t.todos.some((d) => d.priority === 1), n = (k: string) => t.counts[k] ?? 0, now = new Date();
  const at = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', ...o }).format(now), hour = Number(at({ hour: 'numeric', hourCycle: 'h23' }));
  const todo = todoWords(t.todos.map((d) => d.priority), n('new_requests') + n('unassigned_leads'));
  // the first three this role may open
  const actions = ([['New request', '/staff/requests/new'], ['Calendar', '/staff/calendar'], ['Inbox', '/staff/inbox'], ['Money', '/staff/money'], ['Turnovers', '/staff/turnovers']] as const)
    .filter(([, href]) => mayOpen(staff.role, href)).slice(0, 3).map(([label, href]) => ({ label, href }));
  return (<>
    <TodayHero link={Link} title={`Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}`} eyebrow={at({ weekday: 'long', month: 'long', day: 'numeric' })}
      lead={got ? todo.lead : 'The figures did not load.'} actions={actions}
      tiles={[
        { label: 'New requests', value: n('new_requests'), href: '/staff/requests?status=requested', icon: <Inbox />, urgent: true },
        { label: 'Waiting on guest', value: n('waiting_requests'), href: '/staff/requests?status=needs_info', icon: <Clock3 /> },
        { label: 'Open leads', value: n('open_leads'), href: '/staff/leads', icon: <Users /> },
        { label: 'Leads with no owner', value: n('unassigned_leads'), href: '/staff/leads?status=new', icon: <UserRoundX />, urgent: true },
        { label: 'To-dos', value: t.todos.length, href: '#todos', icon: <ListChecks />, urgent, note: todo.note },
        { label: 'Unread alerts', value: n('unread_alerts'), href: '/staff/alerts', icon: <Bell />, urgent: true },
      ]} />
    <Flash sp={await searchParams} />
    {got ? null : <p role="status" className="mb-4 border-l-4 border-[var(--accent)] bg-[var(--bg)] p-3 text-sm">Today did not load this time. The page tries again in a moment.</p>}
    <div id="todos" className="scroll-mt-20"><Card title="To-dos">
      {t.todos.length === 0 ? <Empty>All clear. New requests and enquiries land here.</Empty> : <ul className="today-rows">{t.todos.map((d) => (
        <li key={d.id} className="today-row">
          <div className="today-row__main">{d.priority === 1 && <Badge tone="gold">First</Badge>} {d.url ? <Link href={d.url} className="today-row__open">{datesInWords(d.title)}</Link> : <p className="font-semibold">{datesInWords(d.title)}</p>}{d.detail && <p className="text-sm text-gray-600">{datesInWords(d.detail)}</p>}{d.waits_for && <p className="text-xs text-gray-600">Closes by itself when {d.waits_for}.</p>}<p className="text-xs text-gray-500">{when(d.created_at)}</p></div>
          <div className="today-row__acts">
            <form action={todoSnooze}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value="/staff" /><button className={btn2}>Snooze a day</button></form>
            {d.waits_for ? null : <form action={todoClose}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value="/staff" /><button className={btn2}>Done</button></form>}
          </div>
        </li>))}</ul>}
    </Card></div>
    <Card title="Alerts">
      {t.alerts.length === 0 ? <Empty>No unread alerts.</Empty> : (<>
        <ul className="today-rows mb-3">{t.alerts.map((a) => <li key={a.id} className="today-row"><div className="today-row__main"><Badge tone={a.tier === 'urgent' ? 'warn' : 'plain'}>{a.tier === 'urgent' ? 'Urgent' : 'Alert'}</Badge> <Link href={a.url} className="today-row__open">{a.title}</Link><p className="text-sm text-gray-600">{datesInWords(a.body)}</p></div></li>)}</ul>
        <form action={alertsRead}><input type="hidden" name="back" value="/staff" /><button className={btn2}>Mark all read</button></form></>)}
    </Card>
  </>);
}
