import { Badge, btn2, Card, Empty, Flash, Head, Table, when } from '@/features/portal/ui';
import { bugClose, ownerStep } from '@/server/actions/staff';
import { cacheStats } from '@/server/page-cache';
import { door, requireAdmin } from '@/server/session';

type Health = { schema: number; outbox: { queued: number; stale: number; failed_today: number; sent_today: number }; cache: { rows: number; hits: number }; gazetteer: number; line_set: boolean;
  local_admin: { enabled: boolean; last_used_at: string | null }; client_errors: Array<{ at: string; path: string; message: string; count: number }>;
  bugs: Array<{ id: string; page: string; body: string; status: string; created_at: string; by: string | null }>; owner_steps: Array<{ code: string; title: string; detail: string; done_at: string | null }>;
  jobs: Array<{ name: string; last_ok_at: string | null; last_error: string | null; last_error_at: string | null }> };

export default async function HealthPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireAdmin('/admin/health');
  const h = await door<Health>(staff, 'admin_read', 'health');
  const facts: Array<[string, string, boolean]> = [
    ['Database schema', String(h.schema).padStart(4, '0'), true],
    ['Email waiting', `${h.outbox.queued} (${h.outbox.stale} for more than 30 minutes)`, h.outbox.stale === 0],
    ['Email today', `${h.outbox.sent_today} sent, ${h.outbox.failed_today} failed`, h.outbox.failed_today === 0],
    ['Shared phone line', h.line_set ? 'Set by the hub: Call, Text and WhatsApp buttons are shown' : 'Not provided by the hub yet: the buttons are hidden', h.line_set],
    ['Page cache', `${h.cache.rows} pages kept, ${h.cache.hits} reads served from it; this server: ${cacheStats.memory} from memory, ${cacheStats.database} from the database, ${cacheStats.built} built, ${cacheStats.lastGood} last good copies`, true],
    ['Places gazetteer', `${h.gazetteer} places loaded`, h.gazetteer > 0],
    ['Break-glass admin', h.local_admin.enabled ? `Set up${h.local_admin.last_used_at ? `, last used ${when(h.local_admin.last_used_at)}` : ', never used'}` : 'Not set up (scripts/break-glass.mjs on the server)', h.local_admin.enabled]
  ];
  return (<>
    <Head title="Site health" lead="What the site checks about itself. Trouble here also raises an alert for Admins." />
    <Flash sp={await searchParams} />
    <Card title="Now"><dl className="text-sm divide-y divide-[var(--line)]">{facts.map(([k, v, ok]) => <div key={k} className="py-2 flex flex-wrap justify-between gap-3"><dt className="text-[var(--text-2)]">{k}</dt><dd className="font-medium text-right">{v} <Badge tone={ok ? 'dark' : 'warn'}>{ok ? 'Good' : 'Look'}</Badge></dd></div>)}</dl></Card>
    <Card title="Scheduled jobs">{h.jobs.length === 0 ? <Empty>No job has run yet. The server calls the tick every minute.</Empty> : (
      <Table head={['Job', 'Last good run', 'Last error']}>{h.jobs.map((j) => <tr key={j.name} className="border-b border-[var(--line)]"><td className="p-3 font-medium">{j.name}</td><td className="p-3 whitespace-nowrap">{when(j.last_ok_at) || 'Never'}</td><td className="p-3">{j.last_error ? `${j.last_error} (${when(j.last_error_at)})` : 'None'}</td></tr>)}</Table>)}</Card>
    <Card title="Owner steps">
      <ul className="divide-y divide-[var(--line)] text-sm">{h.owner_steps.map((s) => <li key={s.code} className="py-2 flex flex-wrap items-center justify-between gap-3">
        <span><strong>{s.title}</strong><br /><span className="text-[var(--text-2)]">{s.detail}</span></span>
        <form action={ownerStep} className="flex items-center gap-2"><input type="hidden" name="back" value="/admin/health" /><input type="hidden" name="code" value={s.code} /><input type="hidden" name="done" value={s.done_at ? 'false' : 'true'} />
          <Badge tone={s.done_at ? 'dark' : 'gold'}>{s.done_at ? `Done ${when(s.done_at)}` : 'Open'}</Badge><button className={btn2}>{s.done_at ? 'Reopen' : 'Mark done'}</button></form></li>)}</ul></Card>
    <Card title="Problems reported by staff">{h.bugs.length === 0 ? <Empty>No reports.</Empty> : (
      <ul className="divide-y divide-[var(--line)] text-sm">{h.bugs.map((b) => <li key={b.id} className="py-2">
        <p className="whitespace-pre-line">{b.body}</p><p className="text-xs text-[var(--text-2)]">{b.by ?? 'Staff'}, {when(b.created_at)}, on {b.page} <Badge>{b.status}</Badge></p>
        {b.status === 'open' && <form action={bugClose} className="mt-1 flex gap-2"><input type="hidden" name="back" value="/admin/health" /><input type="hidden" name="id" value={b.id} /><button name="status" value="fixed" className={btn2}>Fixed</button><button name="status" value="closed" className={btn2}>Close</button></form>}</li>)}</ul>)}</Card>
    <Card title="Errors in visitors' browsers (30 days)">{h.client_errors.length === 0 ? <Empty>None recorded.</Empty> : (
      <Table head={['Last seen', 'Page', 'Error', 'Times that day']}>{h.client_errors.map((e) => <tr key={e.at + e.path + e.message} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{when(e.at)}</td><td className="p-3">{e.path}</td><td className="p-3">{e.message}</td><td className="p-3">{e.count}</td></tr>)}</Table>)}</Card>
  </>);
}
