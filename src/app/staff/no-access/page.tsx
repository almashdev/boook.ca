import Link from 'next/link';
import { btn, Card, Head } from '@/features/portal/ui';
import { homeOf, mayOpen, rolesOf } from '@/features/portal/nav';
import { matchPage } from '@/server/mobile/staff/access';
import { requireStaff, ROLE_LABEL } from '@/server/session';

export const metadata = { title: 'Not for your role' };
// Where requireStaff sends a person whose role does not open a page: who the page is for, and the way back.
export default async function NoAccessPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const staff = await requireStaff('/staff/no-access');
  const page = (await searchParams).page ?? '';
  const known = /^\/(staff|admin)(\/[\w/-]*)?$/.test(page) && !mayOpen(staff.role, page);
  const label = known ? (matchPage(page)?.rule.label ?? 'This Admin page') : 'That page';
  return (<>
    <Head title={known ? `This page is for ${rolesOf(page, ROLE_LABEL)}` : 'That page is not for your role'} lead={`${label} does not open for ${ROLE_LABEL[staff.role]}, the role you are signed in with.`} />
    <Card><p className="text-sm mb-4">Everything in your menu is open to you. If you need this page for your work, ask an Admin.</p><Link className={btn} href={homeOf(staff.role)}>Back to {staff.role === 'crew' ? 'Turnovers' : 'Today'}</Link></Card>
  </>);
}
