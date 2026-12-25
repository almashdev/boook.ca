import { Empty, Head, Table, when, words } from '@/features/portal/ui';
import { door, requireAdmin } from '@/server/session';

type L = { id: number; at: string; action: string; subject: string | null; target: string | null; via: string | null; actor: string };
// the door's names in words
const ACT: Record<string, string> = { staff_do: 'Changed (staff)', admin_do: 'Changed (Admin)', ops_do: 'Changed (hub)', 'payout.switch': 'Switched payouts', sign_in: 'Signed in', hub_line_set: 'Set the phone line' };
const plain = (s: string | null) => words(s).replace(/\./g, ' ').replace('e164', 'number');
export default async function LogsPage() {
  const staff = await requireAdmin('/admin/logs');
  const rows = await door<L[]>(staff, 'admin_read', 'audit');
  return (<>
    <Head title="Logs" lead="Every sign-in and every change made through the portal or the hub, newest first. Rows cannot be changed or removed." />
    {rows.length === 0 ? <Empty>Nothing logged yet.</Empty> : (
      <Table head={['When', 'Who', 'Did', 'What', 'On', 'From']}>{rows.map((l) => (
        <tr key={l.id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{when(l.at)}</td><td className="p-3">{l.actor}</td><td className="p-3">{ACT[l.action] ?? plain(l.action)}</td><td className="p-3">{l.subject === 'sso' ? 'Almash hub' : plain(l.subject)}</td>
          <td className="p-3 font-mono text-xs">{l.target ? l.target.slice(0, 8) : ''}</td><td className="p-3">{l.via ?? ''}</td></tr>))}</Table>)}
  </>);
}
