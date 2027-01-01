import { Empty, Head, Table, when } from '@/features/portal/ui';
import { auditQuiet, auditWho, auditWords } from '@almash/kit/audit';
import { door, requireAdmin } from '@/server/session';

type L = { id: number; at: string; action: string; subject: string | null; target: string | null; via: string | null; actor: string };
export default async function LogsPage() {
  const staff = await requireAdmin('/admin/logs');
  const rows = (await door<L[]>(staff, 'admin_read', 'audit')).filter((l) => !auditQuiet(l.action, l.subject)).map((l) => ({ ...l, ...auditWords(l.action, l.subject, { hub_line_set: 'Shared phone line set' }) }));
  return (<>
    <Head title="Logs" lead="Every sign-in and change, newest first. Rows cannot be changed or removed." />
    {rows.length === 0 ? <Empty>Nothing logged yet.</Empty> : (
      <Table head={['When', 'Who', 'Did', 'About', 'Record', 'From']}>{rows.map((l) => (
        <tr key={l.id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{when(l.at)}</td><td className="p-3">{auditWho(l.actor)}</td><td className="p-3">{l.what}</td><td className="p-3">{l.on === 'e164' ? 'phone number' : l.on}</td>
          <td className="p-3 font-mono text-xs">{l.target ? l.target.slice(0, 8) : ''}</td><td className="p-3">{l.via ?? ''}</td></tr>))}</Table>)}
  </>);
}
