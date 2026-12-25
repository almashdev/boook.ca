import Link from 'next/link';
import { Card, Empty, Head, Table, when } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';
import { day } from '@/lib/dates';

type Row = { booking_id: string; number: string; check_in: string; listing: string; guest: string | null; submitted_at: string };
// Guest ID waiting for a check, soonest check-in first. The check-in details open for the guest once it is approved.
export default async function VerifyPage() {
  const staff = await requireStaff('/staff/verify');
  const rows = await door<Row[]>(staff, 'staff_read', 'id_queue');
  return (<>
    <Head title="Guest ID" lead="Check each ID against the name on the stay. Approve it, or say what is wrong so the guest can send it again." />
    <Card>{rows.length === 0 ? <Empty>No ID is waiting.</Empty> : (
      <Table head={['Stay', 'Guest', 'Place', 'Check-in', 'Sent']}>{rows.map((r) => (
        <tr key={r.booking_id} className="border-b border-[var(--line)]"><td className="p-3"><Link href={`/staff/requests/${r.booking_id}#guest-id`} className="underline font-medium">{r.number}</Link></td>
          <td className="p-3">{r.guest ?? ''}</td><td className="p-3">{r.listing}</td><td className="p-3 whitespace-nowrap">{day(r.check_in)}</td><td className="p-3 whitespace-nowrap">{when(r.submitted_at)}</td></tr>))}</Table>)}</Card>
  </>);
}
