import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { StuckHelp } from '@/features/help/StuckHelp';
import { AccountNotices } from '@/features/account/AccountNotices';
import { currentGuest } from '@/server/guest';
import { currentOwner } from '@/server/owners';
import { OwnerDataChecks } from '@/features/portal/DataChecks';

// The owner's pages: the sign-in and owner gate runs here, above the owner skeleton's Suspense boundary, so a visitor
// gets a real 307 to sign-in and a guest who is not an owner a real 307 to the not-yet page (never a streamed 200).
export const metadata = { title: 'Owner account', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/owner';
  let checks: unknown = [];
  if (path !== '/owner/not-yet') {
    if (!(await currentGuest())) redirect(`/account/sign-in?next=${encodeURIComponent(path)}`);
    const owner = await currentOwner();
    if (!owner) redirect('/owner/not-yet');
    checks = owner.home.data_checks;
  }
  // REQ-029: what to fix on the owner's record, on every owner page until it is fixed or put off
  return <><AccountNotices back={path} /><div className="mx-auto max-w-5xl px-4 pt-4 empty:hidden"><OwnerDataChecks issues={checks} back={path} /></div>{children}<StuckHelp /></>;
}
