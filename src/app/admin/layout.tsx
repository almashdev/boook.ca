import { headers } from 'next/headers';
import { Shell } from '@/features/portal/ui';
import { requireAdmin } from '@/server/session';

export const metadata = { title: 'BOOOK admin', robots: { index: false, follow: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/admin';
  const staff = await requireAdmin(path);
  return <Shell role={staff.role} current={path}>{children}</Shell>;
}
