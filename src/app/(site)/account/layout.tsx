import { headers } from 'next/headers';
import { StuckHelp } from '@/features/help/StuckHelp';
import { AccountNotices } from '@/features/account/AccountNotices';

// The guest's account pages: the "Stuck?" help joins them (never on signing or payment, which live elsewhere).
export const dynamic = 'force-dynamic';
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/account';
  return <>{path.startsWith('/account/sign-in') ? null : <AccountNotices back={path} />}{children}<StuckHelp /></>;
}
