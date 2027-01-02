import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { StuckHelp } from '@/features/help/StuckHelp';
import { AccountNotices } from '@/features/account/AccountNotices';
import { Tray } from '@/features/uploads/parts';
import { currentGuest } from '@/server/guest';
import { currentLook } from '@/server/session';
import { LookBar } from '@/features/look/LookBar';

// The guest's account pages: the sign-in gate and the "Stuck?" help (never on signing or payment, which live elsewhere).
// The gate runs here, above the account skeleton's Suspense boundary, so a visitor gets a real 307 to sign-in (the proxy
// turns away visitors with no session cookie before this); a streamed redirect would arrive as a 200 meta refresh.
export const dynamic = 'force-dynamic';
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/account';
  const signIn = path.startsWith('/account/sign-in');
  const g = await currentGuest();
  if (!signIn && !g) redirect(`/account/sign-in?next=${encodeURIComponent(path)}`);
  const look = g?.view ? await currentLook() : null;
  if (look) return <><AccountNotices back={path} />{children}<LookBar what={look.what} until={look.until} /></>;
  return <>{signIn ? null : <AccountNotices back={path} />}{children}<StuckHelp /><Tray queue="account" user={g?.id ?? null} /></>;
}
