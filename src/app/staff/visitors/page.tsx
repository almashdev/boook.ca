import { Empty, Head, Table, when } from '@/features/portal/ui';
import '@almash/kit/lens/lens.css';
import '@almash/kit/live-map/live-map.css';
import { LiveMap } from '@almash/kit/live-map/LiveMap';
import { LensPanel } from '@almash/kit/lens';
import { liveMap, MAP_ROLES } from '@/server/live-map';
import { door, requireStaff } from '@/server/session';

type V = { visitor: string; views: number; first_at: string; last_at: string; last_path: string; referrer: string | null; forms: number; place: string | null };
export default async function VisitorsPage() {
  const staff = await requireStaff('/staff/visitors');
  const seesMap = MAP_ROLES.includes(staff.role);
  const [rows, map] = await Promise.all([door<V[]>(staff, 'staff_read', 'visitors'), seesMap ? liveMap.read(staff).catch(() => undefined) : undefined]);
  return (<>
    <Head title="Visitors" lead="The list shows the last 24 hours, from the site's own beacon. A visitor is a daily anonymous key: no cookies, no names." />
    {seesMap && <section aria-label="Live map" className="mb-6"><LiveMap endpoint="/api/staff/live-map" initial={map} words={{ area: 'Ontario', order: 'Stay', leads: 'Leads and stays' }} /></section>}
    {rows.length === 0 ? <Empty>No visits recorded in the last 24 hours.</Empty> : (
      <Table head={['Visitor', 'Pages', 'Forms', 'Last page', 'Came from', 'Place', 'First seen', 'Last seen']}>{rows.map((v) => (
        <tr key={v.visitor + v.first_at} className="border-b border-gray-100"><td className="p-3 font-mono text-xs">{v.visitor}</td><td className="p-3">{v.views}</td><td className="p-3">{v.forms}</td><td className="p-3">{v.last_path}</td><td className="p-3">{v.referrer ?? 'Direct'}</td><td className="p-3">{v.place ?? ''}</td><td className="p-3 whitespace-nowrap">{when(v.first_at)}</td><td className="p-3 whitespace-nowrap">{when(v.last_at)}</td></tr>))}</Table>)}
    {/* Lens (REQ-103): Admin and Sales see the clicks, replays and heat maps and can watch a live visitor's page */}
    {(staff.role === 'admin' || staff.role === 'sales') && <section aria-labelledby="lens-h" className="mt-8"><h2 id="lens-h" className="text-xl font-bold mb-3">Lens</h2><LensPanel admin={staff.role === 'admin'} /></section>}
  </>);
}
