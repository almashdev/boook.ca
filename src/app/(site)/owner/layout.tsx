import { RowAsked } from '@almash/kit/list/tools';
import '@almash/kit/list/list.css';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { StuckHelp } from '@/features/help/StuckHelp';
import { AccountNotices } from '@/features/account/AccountNotices';
import { Tray } from '@/features/uploads/parts';
import { currentGuest } from '@/server/guest';
import { currentLook } from '@/server/session';
import { LookBar } from '@/features/look/LookBar';
import { currentOwner } from '@/server/owners';

// The owner's pages: the sign-in and owner gate runs here, above the owner skeleton's Suspense boundary, so a visitor
// gets a real 307 to sign-in and a guest who is not an owner a real 307 to the not-yet page (never a streamed 200).
export const metadata = { title: 'Owner account', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/owner';
  const g = await currentGuest();
  if (path !== '/owner/not-yet') {
    if (!g) redirect(`/account/sign-in?next=${encodeURIComponent(path)}`);
    if (!(await currentOwner())) redirect('/owner/not-yet');
  }
  const look = g?.view ? await currentLook() : null;
  if (look) return <><AccountNotices back={path} /><RowAsked />{children}<LookBar what={look.what} until={look.until} /></>;
  // REQ-029: what to fix on the owner's record is in the To do list on the owner's home, once
  return <><AccountNotices back={path} /><RowAsked />{children}<StuckHelp /><Tray queue="account" user={g?.id ?? null} /></>;
}
