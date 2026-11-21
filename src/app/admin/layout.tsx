import { headers } from 'next/headers';
import { Shell } from '@/features/portal/ui';
import { requireAdmin } from '@/server/session';
import { StaffTerms } from '@/features/staff/StaffTerms';

export const metadata = { title: 'BOOOK admin', robots: { index: false, follow: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/admin';
  const staff = await requireAdmin(path);
  return <Shell role={staff.role} current={path}><StaffTerms staff={staff} back={path} />{children}</Shell>;
}
