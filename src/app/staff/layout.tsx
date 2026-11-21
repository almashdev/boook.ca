import { headers } from 'next/headers';
import { Shell } from '@/features/portal/ui';
import { redirect } from 'next/navigation';
import { gateAllows } from '@almash/kit/learn';
import { CREW_PAGES, requireStaff } from '@/server/session';
import { learn, LEARN } from '@/features/learn/server';
import { StaffTerms } from '@/features/staff/StaffTerms';

export const metadata = { title: 'BOOOK staff', robots: { index: false, follow: false } };
// One portal for every staff role. Sign-in is the Almash hub with two-step sign-in; there is no password here.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/staff';
  const staff = await requireStaff(path);
  // a crew member's portal is their turnover jobs
  if (staff.role === 'crew' && !CREW_PAGES.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`))) redirect('/staff/turnovers');
  // the academy gate (off unless an Admin turns it on): until their path is passed, only the academy and the guide open
  if (!gateAllows(path, LEARN) && (await learn.gate(staff.id).catch(() => null))?.blocked) redirect(LEARN.academy);
  return <Shell role={staff.role} current={path}><StaffTerms staff={staff} back={path} />{children}</Shell>;
}
