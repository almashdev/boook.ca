import Link from 'next/link';
import { Badge, btn2, Card, Empty, Flash, Head, TILE_GRID, when } from '@/features/portal/ui';
import { datesInWords } from '@/lib/clock';
import { alertsRead, todoClose, todoSnooze } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Today = { counts: Record<string, number>; todos: Array<{ id: string; kind: string; title: string; detail: string | null; url: string | null; priority: number; created_at: string; waits_for: string | null }>; alerts: Array<{ id: string; tier: string; title: string; body: string | null; url: string; created_at: string }> };
export default async function TodayPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff');
  // its own fallback: a read that fails (the database busy) leaves the page up and says so (the reference platform's Release 46)
  const got = await door<Today>(staff, 'staff_read', 'today').catch(() => null);
  const t: Today = got ?? { counts: {}, todos: [], alerts: [] };
  const tiles: Array<[string, number, string]> = [['New requests', t.counts.new_requests ?? 0, '/staff/requests?status=requested'], ['Waiting on guest', t.counts.waiting_requests ?? 0, '/staff/requests?status=needs_info'],
    ['Open leads', t.counts.open_leads ?? 0, '/staff/leads'], ['Leads with no owner', t.counts.unassigned_leads ?? 0, '/staff/leads?status=new'], ['Unread alerts', t.counts.unread_alerts ?? 0, '/staff/alerts']];
  return (<>
    <Head title="Today" lead="What needs an answer now, newest first." />
    <Flash sp={await searchParams} />
    {got ? null : <p role="status" className="mb-4 border-l-4 border-[var(--accent)] bg-[var(--bg)] p-3 text-sm">Today did not load this time. The page tries again in a moment.</p>}
    <div className={`${TILE_GRID} mb-5`}>{tiles.map(([label, n, href]) => <Link key={label} href={href} className="bg-white border border-gray-200 p-3 sm:p-4 hover:border-[#C9A84C]"><span className="block text-2xl sm:text-3xl font-bold">{n}</span><span className="text-xs sm:text-sm text-gray-600 break-words">{label}</span></Link>)}</div>
    <Card title="To-dos">
      {t.todos.length === 0 ? <Empty>All clear. New requests and enquiries land here.</Empty> : <ul className="divide-y divide-gray-100">{t.todos.map((d) => (
        <li key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
          <div><p className="font-medium">{d.priority === 1 && <Badge tone="gold">First</Badge>} {d.url ? <Link href={d.url} className="underline">{datesInWords(d.title)}</Link> : datesInWords(d.title)}</p>{d.detail && <p className="text-sm text-gray-600">{datesInWords(d.detail)}</p>}{d.waits_for && <p className="text-xs text-gray-600">Closes by itself when {d.waits_for}.</p>}<p className="text-xs text-gray-500">{when(d.created_at)}</p></div>
          <div className="flex gap-2">
            <form action={todoSnooze}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value="/staff" /><button className={btn2}>Snooze a day</button></form>
            {d.waits_for ? null : <form action={todoClose}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value="/staff" /><button className={btn2}>Done</button></form>}
          </div>
        </li>))}</ul>}
    </Card>
    <Card title="Alerts">
      {t.alerts.length === 0 ? <Empty>No unread alerts.</Empty> : (<>
        <ul className="divide-y divide-gray-100 mb-3">{t.alerts.map((a) => <li key={a.id} className="py-2"><Badge tone={a.tier === 'urgent' ? 'warn' : 'plain'}>{a.tier === 'urgent' ? 'Urgent' : 'Alert'}</Badge> <Link href={a.url} className="underline font-medium">{a.title}</Link> <span className="text-sm text-gray-600">{datesInWords(a.body)}</span></li>)}</ul>
        <form action={alertsRead}><input type="hidden" name="back" value="/staff" /><button className={btn2}>Mark all read</button></form></>)}
    </Card>
  </>);
}
