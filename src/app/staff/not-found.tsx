import Link from 'next/link';
import { btn, Card, Head } from '@/features/portal/ui';
import { homeOf } from '@/features/portal/nav';
import { currentStaff } from '@/server/session';

export const metadata = { title: 'Not found' };
// A record that is gone or a mistyped address inside the portal: the menu stays, and the way back is the person's own first page.
// Asks who is here without the page rule: Next draws this beside every page, and a redirect here would reach crew's own pages.
export default async function StaffNotFound() {
  const role = (await currentStaff())?.role, crew = role === 'crew';
  return (<>
    <Head title="We could not find that" lead="The record may be removed, or the address is mistyped." />
    <Card><p className="text-sm mb-4">Pick a page in the menu, or search by name or number.</p><Link className={btn} href={role ? homeOf(role) : '/staff'}>Back to {crew ? 'Turnovers' : 'Today'}</Link></Card>
  </>);
}
