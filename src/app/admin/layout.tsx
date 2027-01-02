import { headers } from 'next/headers';
import { Shell } from '@/features/portal/ui';
import { requireAdmin } from '@/server/session';
import { Tray } from '@/features/uploads/parts';
import { inboxWaits } from '@/server/inbox';
import { sortsOf } from '@/server/list-sorts';
import { StaffTerms } from '@/features/staff/StaffTerms';

export const metadata = { title: 'BOOOK admin', robots: { index: false, follow: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const h = await headers(), path = h.get('x-path') ?? '/admin';
  const staff = await requireAdmin(path + (h.get('x-search') ?? ''));
  const [sorts, waits] = await Promise.all([sortsOf(staff.id), inboxWaits(staff)]);
  return <Shell role={staff.role} sorts={sorts} waits={waits}><StaffTerms staff={staff} back={path} />{children}<Tray queue="staff" user={staff.id} /></Shell>;
}
