import { StuckHelp } from '@/features/help/StuckHelp';

export const metadata = { title: 'Owner account', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default function OwnerLayout({ children }: { children: React.ReactNode }) { return <>{children}<StuckHelp /></>; }
