import { Empty, Head, Table, when } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';

type V = { visitor: string; views: number; first_at: string; last_at: string; last_path: string; referrer: string | null; forms: number; place: string | null };
export default async function VisitorsPage() {
  const staff = await requireStaff('/staff/visitors');
  const rows = await door<V[]>(staff, 'staff_read', 'visitors');
  return (<>
    <Head title="Visitors" lead="The last 24 hours, from the site's own beacon. A visitor is a daily anonymous key: no cookies, no names." />
    {rows.length === 0 ? <Empty>No visits recorded in the last 24 hours.</Empty> : (
      <Table head={['Visitor', 'Pages', 'Forms', 'Last page', 'Came from', 'Place', 'First seen', 'Last seen']}>{rows.map((v) => (
        <tr key={v.visitor + v.first_at} className="border-b border-gray-100"><td className="p-3 font-mono text-xs">{v.visitor}</td><td className="p-3">{v.views}</td><td className="p-3">{v.forms}</td><td className="p-3">{v.last_path}</td><td className="p-3">{v.referrer ?? 'Direct'}</td><td className="p-3">{v.place ?? ''}</td><td className="p-3 whitespace-nowrap">{when(v.first_at)}</td><td className="p-3 whitespace-nowrap">{when(v.last_at)}</td></tr>))}</Table>)}
  </>);
}
