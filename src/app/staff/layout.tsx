import { headers } from 'next/headers';
import { Shell } from '@/features/portal/ui';
import { redirect } from 'next/navigation';
import { gateAllows } from '@almash/kit/learn';
import { requireStaff } from '@/server/session';
import { learn, LEARN } from '@/features/learn/server';
import { Tray } from '@/features/uploads/parts';
import { inboxWaits } from '@/server/inbox';
import { sortsOf } from '@/server/list-sorts';
import { StaffTerms } from '@/features/staff/StaffTerms';

export const metadata = { title: 'BOOOK staff', robots: { index: false, follow: false } };
// One portal for every staff role. Sign-in is the Almash hub with two-step sign-in; there is no password here.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const h = await headers(), path = h.get('x-path') ?? '/staff';
  const staff = await requireStaff(path + (h.get('x-search') ?? ''));
  // the academy gate (off unless an Admin turns it on): until their path is passed, only the academy and the guide open
  const [gate, sorts, waits] = await Promise.all([gateAllows(path, LEARN) ? null : learn.gate(staff.id).catch(() => null), sortsOf(staff.id), inboxWaits(staff)]);
  if (gate?.blocked) redirect(LEARN.academy);
  return <Shell role={staff.role} look={staff.look} sorts={sorts} waits={waits}><StaffTerms staff={staff} back={path} />{children}{!staff.look && <Tray queue="staff" user={staff.id} />}</Shell>;
}
