import { Card, Empty, Head, Table } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';

type Row = { slug: string; title: string; scans: number; clicks: number; cars: number; boats: number; tickets: number; chauffeur: number };

// Which property sent how many guests to cars, boats, tickets and chauffeur, last 30 days (REQ-026).
export default async function ReferralsPage() {
  const staff = await requireStaff('/staff/referrals');
  const rows = await door<Row[]>(staff, 'staff_read', 'referrals');
  return (<>
    <Head title="QR referrals" lead="Which property sent guests to cars, boats, tickets and chauffeur, in the last 30 days." />
    <Card title={`Properties (${rows.length})`}>
      {rows.length === 0 ? <Empty>No scans yet. They appear once a guest scans a property code.</Empty> : (
        <Table head={['Property', 'Scans', 'Clicks', 'Cars', 'Boats', 'Tickets', 'Chauffeur']}>{rows.map((r) => (
        <tr key={r.slug} className="border-b border-[var(--line)]"><td className="p-3">{r.title}</td><td className="p-3">{r.scans}</td><td className="p-3">{r.clicks}</td><td className="p-3">{r.cars}</td><td className="p-3">{r.boats}</td><td className="p-3">{r.tickets}</td><td className="p-3">{r.chauffeur}</td></tr>))}</Table>)}
    </Card>
  </>);
}
