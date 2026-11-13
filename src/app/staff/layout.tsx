import { headers } from 'next/headers';
import { Shell } from '@/features/portal/ui';
import { requireStaff } from '@/server/session';

export const metadata = { title: 'BOOOK staff', robots: { index: false, follow: false } };
// One portal for every staff role. Sign-in is the Almash hub with two-step sign-in; there is no password here.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/staff';
  const staff = await requireStaff(path);
  return <Shell role={staff.role} current={path}>{children}</Shell>;
}
