import Link from 'next/link';
import { Badge, Card, Empty, Flash, Head, Table, when, words } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';

type Row = { id: string; status: string; due_at: string; number: string; check_out: string; listing: string; location: string; assignee: string | null; mine: boolean; damage_found: boolean; done_at: string | null; items: number; ticked: number; photos: number };

// Turnovers: one job per check-out, due before the next guests arrive. A crew member sees the jobs given to them and
// the ones nobody has taken; Operations sees every job and gives them out.
export default async function TurnoversPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/turnovers');
  const rows = await door<Row[]>(staff, 'staff_read', 'turnovers');
  const open = rows.filter((r) => r.status !== 'done'), done = rows.filter((r) => r.status === 'done');
  const list = (rs: Row[]) => (
    <Table head={['Place', 'Ready by', 'Status', 'Checklist', 'Photos', 'Crew']}>{rs.map((r) => (
      <tr key={r.id} className="border-b border-[var(--line)]">
        <td className="p-3"><Link href={`/staff/turnovers/${r.id}`} className="underline font-medium rowlink" data-guide="turnover-open">{r.listing}</Link><span className="block text-xs text-[var(--text-2)]">{r.location}, after {r.number}</span></td>
        <td className="p-3 whitespace-nowrap">{when(r.due_at)}</td>
        <td className="p-3"><Badge tone={r.status === 'started' ? 'gold' : r.status === 'done' ? (r.damage_found ? 'warn' : 'dark') : 'plain'}>{r.damage_found ? 'done, damage found' : words(r.status)}</Badge></td>
        <td className="p-3">{r.ticked} of {r.items}</td><td className="p-3">{r.photos}</td><td className="p-3">{r.assignee ?? 'Nobody yet'}{r.mine ? ' (you)' : ''}</td></tr>))}</Table>);
  return (<>
    <Head title="Turnovers" lead="Clean, check and photograph the place after every stay, before the next guests arrive." />
    <Flash sp={await searchParams} />
    <Card title={`To do (${open.length})`}>{open.length ? list(open) : <Empty>No turnover is waiting.</Empty>}</Card>
    <Card title={`Done in the last 7 days (${done.length})`}>{done.length ? list(done) : <Empty>Nothing done this week yet.</Empty>}</Card>
  </>);
}
