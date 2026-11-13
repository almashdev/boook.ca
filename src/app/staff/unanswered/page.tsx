import Link from 'next/link';
import { Badge, Empty, Head, Table, when } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';

type U = { kind: 'request' | 'lead'; id: string; label: string; since: string; url: string; owner: string | null };
export default async function UnansweredPage() {
  const staff = await requireStaff('/staff/unanswered');
  const rows = await door<U[]>(staff, 'staff_read', 'unanswered');
  return (<>
    <Head title="Unanswered" lead="Everyone who is waiting on us, longest wait first: stay requests with no answer and new leads nobody has contacted." />
    {rows.length === 0 ? <Empty>Nobody is waiting. Good work.</Empty> : (
      <Table head={['Waiting since', 'What', 'Kind', 'Owner']}>{rows.map((u) => (
        <tr key={u.kind + u.id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{when(u.since)}</td><td className="p-3 font-medium"><Link href={u.url} className="underline">{u.label}</Link></td>
          <td className="p-3"><Badge tone={u.kind === 'request' ? 'gold' : 'plain'}>{u.kind === 'request' ? 'Stay request' : 'Lead'}</Badge></td><td className="p-3">{u.owner ?? 'Nobody yet'}</td></tr>))}</Table>)}
  </>);
}
