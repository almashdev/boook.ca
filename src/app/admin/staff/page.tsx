import { Badge, Empty, Head, Table, when, words } from '@/features/portal/ui';
import { door, requireAdmin } from '@/server/session';

type S = { id: string; name: string; role: string; owner: boolean; active: boolean; last_sign_in_at: string | null };
export default async function StaffPage() {
  const staff = await requireAdmin('/admin/staff');
  const rows = await door<S[]>(staff, 'admin_read', 'staff');
  return (<>
    <Head title="Staff" lead="People and roles are managed in the Almash hub. Ending someone there ends their access here at once." />
    {rows.length === 0 ? <Empty>Nobody has signed in yet.</Empty> : (
      <Table head={['Name', 'Role', 'Access', 'Last sign-in']}>{rows.map((s) => <tr key={s.id} className="border-b border-gray-100"><td className="p-3 font-medium">{s.name}{s.owner ? ' (owner)' : ''}</td><td className="p-3 capitalize">{words(s.role)}</td><td className="p-3">{s.active ? <Badge tone="dark">Active</Badge> : <Badge>Ended</Badge>}</td><td className="p-3 whitespace-nowrap">{when(s.last_sign_in_at)}</td></tr>)}</Table>)}
  </>);
}
