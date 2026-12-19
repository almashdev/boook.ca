import { Empty, Head, Table, when } from '@/features/portal/ui';
import '@almash/kit/lens/lens.css';
import { LensPanel } from '@almash/kit/lens';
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
    {/* Lens (REQ-103): Admin and Sales see the clicks, replays and heat maps and can watch a live visitor's page */}
    {(staff.role === 'admin' || staff.role === 'sales') && <section aria-labelledby="lens-h" className="mt-8"><h2 id="lens-h" className="text-xl font-bold mb-3">Lens</h2><LensPanel admin={staff.role === 'admin'} /></section>}
  </>);
}
