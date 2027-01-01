import Link from 'next/link';
import { btn, Card, Head } from '@/features/portal/ui';
import { homeOf } from '@/features/portal/nav';
import { requireStaff } from '@/server/session';

export const metadata = { title: 'Not found' };
// A record that is gone or a mistyped address inside the portal: the menu stays, and the way back is the person's own first page.
export default async function StaffNotFound() {
  const staff = await requireStaff('/staff');
  return (<>
    <Head title="We could not find that" lead="The record may be removed, or the address is mistyped." />
    <Card><p className="text-sm mb-4">Pick a page in the menu, or search for it by name or number.</p><Link className={btn} href={homeOf(staff.role)}>Back to {staff.role === 'crew' ? 'Turnovers' : 'Today'}</Link></Card>
  </>);
}
