import { headers } from 'next/headers';
import { StuckHelp } from '@/features/help/StuckHelp';
import { AccountNotices } from '@/features/account/AccountNotices';

export const metadata = { title: 'Owner account', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-path') ?? '/owner';
  return <><AccountNotices back={path} />{children}<StuckHelp /></>;
}
