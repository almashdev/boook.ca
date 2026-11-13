import { headers } from 'next/headers';
import { Shell } from '@/features/portal/ui';
import { redirect } from 'next/navigation';
import { CREW_PAGES, requireStaff } from '@/server/session';

export const metadata = { title: 'BOOOK staff', robots: { index: false, follow: false } };
// One portal for every staff role. Sign-in is the Almash hub with two-step sign-in; there is no password here.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/staff';
  const staff = await requireStaff(path);
  // a crew member's portal is their turnover jobs
  if (staff.role === 'crew' && !CREW_PAGES.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`))) redirect('/staff/turnovers');
  return <Shell role={staff.role} current={path}>{children}</Shell>;
}
