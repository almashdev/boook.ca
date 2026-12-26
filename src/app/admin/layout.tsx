import { headers } from 'next/headers';
import { Shell } from '@/features/portal/ui';
import { requireAdmin } from '@/server/session';
import { Tray } from '@/features/uploads/parts';
import { sortsOf } from '@/server/list-sorts';
import { StaffTerms } from '@/features/staff/StaffTerms';

export const metadata = { title: 'BOOOK admin', robots: { index: false, follow: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/admin';
  const staff = await requireAdmin(path);
  const sorts = await sortsOf(staff.id);
  return <Shell role={staff.role} sorts={sorts}><StaffTerms staff={staff} back={path} />{children}<Tray queue="staff" user={staff.id} /></Shell>;
}
